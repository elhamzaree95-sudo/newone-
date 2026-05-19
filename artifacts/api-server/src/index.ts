import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import app from "./app";
import { logger } from "./lib/logger";
import { verifyToken } from "./lib/auth";
import { db, usersTable, groupMembersTable, groupsTable, statusesTable } from "@workspace/db";
import { eq, lt } from "drizzle-orm";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const httpServer = createServer(app);

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
  path: "/socket.io",
});

// Make io accessible to route handlers
app.set("io", io);

// Track connected users: userId -> Set of socket IDs
const userSockets = new Map<number, Set<string>>();

io.on("connection", (socket) => {
  let authenticatedUserId: number | null = null;

  socket.on("authenticate", async (token: string) => {
    try {
      const payload = verifyToken(token);
      authenticatedUserId = payload.userId;

      // Join user room
      socket.join(`user:${authenticatedUserId}`);

      // Join all group rooms the user belongs to
      const memberships = await db
        .select({ groupId: groupMembersTable.groupId })
        .from(groupMembersTable)
        .where(eq(groupMembersTable.userId, authenticatedUserId));

      for (const { groupId } of memberships) {
        socket.join(`group:${groupId}`);
      }

      // Track socket
      if (!userSockets.has(authenticatedUserId)) {
        userSockets.set(authenticatedUserId, new Set());
      }
      userSockets.get(authenticatedUserId)!.add(socket.id);

      // Mark user online in DB
      await db
        .update(usersTable)
        .set({ isOnline: true })
        .where(eq(usersTable.id, authenticatedUserId));

      // Notify friends of online status
      socket.broadcast.emit("user_online", { userId: authenticatedUserId });

      logger.info({ userId: authenticatedUserId }, "Socket authenticated");
    } catch {
      logger.warn("Socket authentication failed");
      socket.disconnect();
    }
  });

  socket.on("typing", (data: { toUserId: number; isTyping: boolean }) => {
    if (!authenticatedUserId) return;
    io.to(`user:${data.toUserId}`).emit("typing", {
      userId: authenticatedUserId,
      isTyping: data.isTyping,
    });
  });

  socket.on("disconnect", async () => {
    if (!authenticatedUserId) return;

    const sockets = userSockets.get(authenticatedUserId);
    if (sockets) {
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        userSockets.delete(authenticatedUserId);

        // Mark offline
        await db
          .update(usersTable)
          .set({ isOnline: false, lastSeen: new Date() })
          .where(eq(usersTable.id, authenticatedUserId));

        socket.broadcast.emit("user_offline", { userId: authenticatedUserId });
        logger.info({ userId: authenticatedUserId }, "User went offline");
      }
    }
  });
});

// ─── Announcement Group Init ─────────────────────────────────────────────────
async function initAnnouncementGroup() {
  try {
    const [existing] = await db.select({ id: groupsTable.id }).from(groupsTable).where(eq(groupsTable.isAnnouncement, true)).limit(1);
    if (existing) { logger.info({ groupId: existing.id }, "Announcement group already exists"); return; }

    // Find the first admin user
    const [admin] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.role, "admin")).limit(1);
    if (!admin) { logger.warn("No admin user found; skipping announcement group creation"); return; }

    const [group] = await db.insert(groupsTable).values({
      name: "📢 Announcements",
      description: "Official announcements from the admin. Only admins can post here.",
      isAnnouncement: true,
      createdBy: admin.id,
    }).returning();

    await db.insert(groupMembersTable).values({ groupId: group.id, userId: admin.id, role: "admin" });

    // Add all existing users as members
    const allUsers = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.id, admin.id));
    // (already added admin above; other users join on registration)

    logger.info({ groupId: group.id }, "Announcement group created");
  } catch (err) {
    logger.error({ err }, "Failed to init announcement group");
  }
}

// ─── Status Cleanup Cron ────────────────────────────────────────────────────
async function cleanupExpiredStatuses() {
  try {
    await db.delete(statusesTable).where(lt(statusesTable.expiresAt, new Date()));
    logger.debug("Expired statuses cleaned up");
  } catch (err) {
    logger.error({ err }, "Failed to clean up expired statuses");
  }
}

// Run on startup, then every hour
cleanupExpiredStatuses();
setInterval(cleanupExpiredStatuses, 60 * 60 * 1000);

// Init announcement group on startup
initAnnouncementGroup();

httpServer.listen(port, (err?: Error) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }
  logger.info({ port }, "Server listening");
});
