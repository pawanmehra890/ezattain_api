CREATE TABLE IF NOT EXISTS menus (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "menuName" VARCHAR NOT NULL,
  "menuCode" VARCHAR NOT NULL,
  "menuLabel" VARCHAR NOT NULL,
  "menuSlug" VARCHAR NOT NULL,
  "menuIcon" VARCHAR,
  "accessType" VARCHAR NOT NULL DEFAULT 'Admin',
  "parentId" VARCHAR NOT NULL DEFAULT '0',
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "order" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "UQ_menus_menuCode" UNIQUE ("menuCode")
);

CREATE INDEX IF NOT EXISTS "IDX_menus_menuCode" ON "menus" ("menuCode");
CREATE INDEX IF NOT EXISTS "IDX_menus_parentId" ON "menus" ("parentId");
