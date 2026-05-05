import { Router } from "express";
import { db, usersTable } from "@workspace/db";
import { eq, ilike, or, and, ne } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../lib/auth";
import { SearchUsersQueryParams, GetUserByIdParams } from "@workspace/api-zod";
import { formatUserProfile, formatUserSummary, getFriendStatus } from "../lib/userHelpers";

const router = Router();

// GET /users/search
router.get("/users/search", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const parsed = SearchUsersQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { q, limit } = parsed.data;
  const searchLimit = limit ?? 20;

  const users = await db
    .select()
    .from(usersTable)
    .where(
      and(
        ne(usersTable.id, req.userId!),
        or(
          ilike(usersTable.username, `%${q}%`),
          ilike(usersTable.displayName, `%${q}%`),
        ),
      ),
    )
    .limit(searchLimit);

  const results = await Promise.all(
    users.map(async (user) => {
      const friendStatus = await getFriendStatus(req.userId!, user.id);
      return formatUserSummary(user, req.userId, friendStatus);
    }),
  );

  res.json(results);
});

// GET /users/:userId
router.get("/users/:userId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const raw = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
  const params = GetUserByIdParams.safeParse({ userId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, params.data.userId)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json(formatUserProfile(user));
});

export default router;
