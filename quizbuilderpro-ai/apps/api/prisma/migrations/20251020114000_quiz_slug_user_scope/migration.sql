-- Adjust Quiz slug uniqueness to be scoped per user
-- SQLite syntax

-- Drop global unique index on slug
DROP INDEX IF EXISTS "Quiz_slug_key";

-- Create composite unique index on (userId, slug)
CREATE UNIQUE INDEX "Quiz_userId_slug_key" ON "Quiz"("userId", "slug");
