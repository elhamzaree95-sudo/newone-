import { Router } from "express";
import { db, usersTable, messagesTable } from "@workspace/db";
import { eq, and, or, lt, desc } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../lib/auth";
import {
  SendMessageParams,
  SendMessageBody,
  GetMessagesParams,
  GetMessagesQueryParams,
  MarkMessagesReadParams,
  EditMessageParams,
  EditMessageBody,
  DeleteMessageParams,
  DeleteMessageQueryParams,
} from "@workspace/api-zod";
import { areFriends, isEitherBlocked } from "../lib/userHelpers";

const router = Router();

function parseIntParam(val: string | string[]): number {
  const raw = Array.isArray(val) ? val[0] : val;
  return parseInt(raw, 10);
}

function formatMessage(msg: typeof messagesTable.$inferSelect) {
  return {
    id: msg.id,
    senderId: msg.senderId,
    receiverId: msg.receiverId,
    content: msg.content,
    isRead: msg.isRead,
    isEdited: msg.isEdited,
    deletedForSender: msg.deletedForSender,
    deletedForReceiver: msg.deletedForReceiver,
    createdAt: msg.createdAt.toISOString(),
    updatedAt: msg.updatedAt.toISOString(),
  };
}

// GET /messages/:friendId
router.get("/messages/:friendId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const friendIdNum = parseIntParam(req.params.friendId);
  const params = GetMessagesParams.safeParse({ friendId: friendIdNum });
  if (!params.success) {
    res.status(400).json({ error: "Invalid friend ID" });
    return;
  }

  const qp = GetMessagesQueryParams.safeParse(req.query);
  const limit = qp.success ? (qp.data.limit ?? 50) : 50;
  const before = qp.success ? qp.data.before : undefined;

  // Verify friendship and block
  const friends = await areFriends(userId, params.data.friendId);
  if (!friends) {
    res.status(403).json({ error: "Not friends" });
    return;
  }

  const blocked = await isEitherBlocked(userId, params.data.friendId);
  if (blocked) {
    res.status(403).json({ error: "Blocked" });
    return;
  }

  const conditions = [
    or(
      and(eq(messagesTable.senderId, userId), eq(messagesTable.receiverId, params.data.friendId)),
      and(eq(messagesTable.senderId, params.data.friendId), eq(messagesTable.receiverId, userId)),
    ),
  ];

  if (before) {
    conditions.push(lt(messagesTable.id, before));
  }

  const messages = await db
    .select()
    .from(messagesTable)
    .where(and(...conditions))
    .orderBy(desc(messagesTable.createdAt))
    .limit(limit);

  // Filter deleted messages per user view
  const filtered = messages
    .filter((msg) => {
      if (msg.senderId === userId && msg.deletedForSender) return false;
      if (msg.receiverId === userId && msg.deletedForReceiver) return false;
      return true;
    })
    .reverse();

  res.json(filtered.map(formatMessage));
});

// POST /messages/:friendId
router.post("/messages/:friendId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const friendIdNum = parseIntParam(req.params.friendId);
  const params = SendMessageParams.safeParse({ friendId: friendIdNum });
  if (!params.success) {
    res.status(400).json({ error: "Invalid friend ID" });
    return;
  }

  const body = SendMessageBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  // Verify friendship
  const friends = await areFriends(userId, params.data.friendId);
  if (!friends) {
    res.status(403).json({ error: "You can only message friends" });
    return;
  }

  const blocked = await isEitherBlocked(userId, params.data.friendId);
  if (blocked) {
    res.status(403).json({ error: "Blocked" });
    return;
  }

  const [message] = await db
    .insert(messagesTable)
    .values({
      senderId: userId,
      receiverId: params.data.friendId,
      content: body.data.content,
    })
    .returning();

  const formatted = formatMessage(message);

  // Emit via socket if available
  const io = req.app.get("io");
  if (io) {
    io.to(`user:${params.data.friendId}`).emit("new_message", { message: formatted });
    io.to(`user:${userId}`).emit("new_message", { message: formatted });
  }

  res.status(201).json(formatted);
});

// POST /messages/:friendId/read
router.post("/messages/:friendId/read", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const friendIdNum = parseIntParam(req.params.friendId);
  const params = MarkMessagesReadParams.safeParse({ friendId: friendIdNum });
  if (!params.success) {
    res.status(400).json({ error: "Invalid friend ID" });
    return;
  }

  await db
    .update(messagesTable)
    .set({ isRead: true })
    .where(
      and(
        eq(messagesTable.senderId, params.data.friendId),
        eq(messagesTable.receiverId, userId),
        eq(messagesTable.isRead, false),
      ),
    );

  const io = req.app.get("io");
  if (io) {
    io.to(`user:${params.data.friendId}`).emit("message_read", { friendId: userId });
  }

  res.json({ success: true, message: "Messages marked as read" });
});

// PATCH /messages/single/:messageId
router.patch("/messages/single/:messageId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const messageIdNum = parseIntParam(req.params.messageId);
  const params = EditMessageParams.safeParse({ messageId: messageIdNum });
  if (!params.success) {
    res.status(400).json({ error: "Invalid message ID" });
    return;
  }

  const body = EditMessageBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [message] = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.id, params.data.messageId))
    .limit(1);

  if (!message) {
    res.status(404).json({ error: "Message not found" });
    return;
  }

  if (message.senderId !== userId) {
    res.status(403).json({ error: "Cannot edit someone else's message" });
    return;
  }

  const [updated] = await db
    .update(messagesTable)
    .set({ content: body.data.content, isEdited: true })
    .where(eq(messagesTable.id, message.id))
    .returning();

  const formatted = formatMessage(updated);

  const io = req.app.get("io");
  if (io) {
    io.to(`user:${message.receiverId}`).emit("message_edited", { message: formatted });
    io.to(`user:${userId}`).emit("message_edited", { message: formatted });
  }

  res.json(formatted);
});

// DELETE /messages/single/:messageId
router.delete("/messages/single/:messageId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const messageIdNum = parseIntParam(req.params.messageId);
  const params = DeleteMessageParams.safeParse({ messageId: messageIdNum });
  if (!params.success) {
    res.status(400).json({ error: "Invalid message ID" });
    return;
  }

  const qp = DeleteMessageQueryParams.safeParse(req.query);
  const forBoth = qp.success ? qp.data.forBoth : false;

  const [message] = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.id, params.data.messageId))
    .limit(1);

  if (!message) {
    res.status(404).json({ error: "Message not found" });
    return;
  }

  if (message.senderId !== userId && message.receiverId !== userId) {
    res.status(403).json({ error: "Cannot delete this message" });
    return;
  }

  if (forBoth && message.senderId !== userId) {
    res.status(403).json({ error: "Only sender can delete for both" });
    return;
  }

  if (forBoth) {
    await db
      .update(messagesTable)
      .set({ deletedForSender: true, deletedForReceiver: true })
      .where(eq(messagesTable.id, message.id));
  } else {
    if (message.senderId === userId) {
      await db.update(messagesTable).set({ deletedForSender: true }).where(eq(messagesTable.id, message.id));
    } else {
      await db.update(messagesTable).set({ deletedForReceiver: true }).where(eq(messagesTable.id, message.id));
    }
  }

  const io = req.app.get("io");
  if (io) {
    io.to(`user:${message.senderId}`).emit("message_deleted", { messageId: message.id, forBoth });
    if (forBoth) {
      io.to(`user:${message.receiverId}`).emit("message_deleted", { messageId: message.id, forBoth });
    }
  }

  res.json({ success: true, message: "Message deleted" });
});

export default router;
