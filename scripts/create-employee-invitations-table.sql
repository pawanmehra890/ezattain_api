-- Create employee_invitations table
CREATE TABLE IF NOT EXISTS employee_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  invited_email VARCHAR(255) NOT NULL,
  mobile VARCHAR(30),
  country_code VARCHAR(10) DEFAULT '+1',
  mobile_verified BOOLEAN DEFAULT false,
  country VARCHAR(100),
  state VARCHAR(100),
  city VARCHAR(100),
  address TEXT,
  zipcode VARCHAR(20),
  password VARCHAR(255),
  token VARCHAR(255) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  shelter_id UUID NOT NULL,
  company_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance and uniqueness constraints
CREATE INDEX IF NOT EXISTS idx_employee_invitations_invited_email
  ON employee_invitations (invited_email);

CREATE UNIQUE INDEX IF NOT EXISTS idx_employee_invitations_token
  ON employee_invitations (token);

CREATE INDEX IF NOT EXISTS idx_employee_invitations_shelter_id
  ON employee_invitations (shelter_id);

CREATE INDEX IF NOT EXISTS idx_employee_invitations_company_id
  ON employee_invitations (company_id);
