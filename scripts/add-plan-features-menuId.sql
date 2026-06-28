ALTER TABLE plan_features ADD COLUMN IF NOT EXISTS "menuId" UUID NULL;
ALTER TABLE plan_features ADD CONSTRAINT "FK_plan_features_menuId" FOREIGN KEY ("menuId") REFERENCES menus("id") ON DELETE SET NULL;
