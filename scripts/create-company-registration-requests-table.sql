-- Company registration requests (admin-approved signup flow)
CREATE TABLE IF NOT EXISTS company_registration_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "firstName" VARCHAR(100) NOT NULL,
  "lastName" VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL,
  "mobileNumber" VARCHAR(30) NOT NULL,
  "companyName" VARCHAR(200) NOT NULL,
  "companyAddress" TEXT NOT NULL,
  country VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  city VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  "activationToken" VARCHAR(255),
  "activationTokenExpiresAt" TIMESTAMPTZ,
  "approvedAt" TIMESTAMPTZ,
  "approvedBy" UUID,
  "activatedAt" TIMESTAMPTZ,
  "authUserId" UUID,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_company_registration_requests_email
  ON company_registration_requests (email);

CREATE UNIQUE INDEX IF NOT EXISTS idx_company_registration_requests_activation_token
  ON company_registration_requests ("activationToken")
  WHERE "activationToken" IS NOT NULL;
