-- Create coupons table
CREATE TABLE IF NOT EXISTS coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(255) NOT NULL,
  description text,
  discount_type varchar(50) NOT NULL,
  discount_value decimal(10, 2) NOT NULL,
  max_uses integer,
  used_count integer NOT NULL DEFAULT 0,
  max_uses_per_user integer,
  min_order_amount decimal(10, 2),
  start_date timestamptz,
  end_date timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  is_deleted boolean NOT NULL DEFAULT false,
  company_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enforce case-insensitive unique constraint on code for non-deleted coupons
CREATE UNIQUE INDEX IF NOT EXISTS idx_coupons_code_unique_active 
ON coupons(lower(code)) 
WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS idx_coupons_company_id ON coupons(company_id);

-- Create coupon usages table
CREATE TABLE IF NOT EXISTS coupon_usages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  discount_amount decimal(10, 2) NOT NULL,
  order_id varchar(255),
  used_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coupon_usages_coupon_id ON coupon_usages(coupon_id);
CREATE INDEX IF NOT EXISTS idx_coupon_usages_user_id ON coupon_usages(user_id);
