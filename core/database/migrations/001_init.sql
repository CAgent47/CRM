-- A1 CRM initial schema. Database creation is done outside (docker env / CREATE DATABASE).
-- Statuses/roles are TEXT + CHECK (easier to evolve than ENUM types).
-- Keep in sync with core/*/schemas.py and core/permission_handler.py (tests verify this).

CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END $$;

CREATE TABLE customers (
    customer_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    first_name       VARCHAR(100) NOT NULL,
    last_name        VARCHAR(100) NOT NULL,
    phone            VARCHAR(20),
    customer_address TEXT,
    birth_date       DATE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT customers_phone_format CHECK (phone IS NULL OR phone ~ '^\+?[0-9]{7,15}$')
);
CREATE UNIQUE INDEX customers_phone_key ON customers (phone) WHERE phone IS NOT NULL;
CREATE INDEX customers_name_idx ON customers (last_name, first_name);

CREATE TABLE users (
    user_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username      VARCHAR(100) NOT NULL
                  CONSTRAINT users_username_format CHECK (username ~ '^[a-z0-9_.-]{3,100}$'),
    password_hash TEXT NOT NULL,
    user_role     TEXT NOT NULL DEFAULT 'operator'
                  CONSTRAINT users_role_valid CHECK (user_role IN ('admin', 'manager', 'operator')),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_username_key ON users (lower(username));

CREATE TABLE invoices (
    invoice_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id    BIGINT NOT NULL REFERENCES customers (customer_id),
    invoice_date   DATE NOT NULL DEFAULT CURRENT_DATE,
    total_amount   NUMERIC(15, 2) NOT NULL CONSTRAINT invoices_total_nonneg CHECK (total_amount >= 0),
    invoice_status TEXT NOT NULL DEFAULT 'draft'
                   CONSTRAINT invoices_status_valid
                   CHECK (invoice_status IN ('draft', 'issued', 'partially_paid', 'paid', 'cancelled')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX invoices_customer_idx ON invoices (customer_id);
CREATE INDEX invoices_status_idx ON invoices (invoice_status);

CREATE TABLE payments (
    payment_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    invoice_id     BIGINT NOT NULL REFERENCES invoices (invoice_id),
    amount         NUMERIC(15, 2) NOT NULL CONSTRAINT payments_amount_positive CHECK (amount > 0),
    payment_date   DATE NOT NULL DEFAULT CURRENT_DATE,
    payment_method TEXT NOT NULL
                   CONSTRAINT payments_method_valid CHECK (payment_method IN ('cash', 'card', 'transfer', 'check')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX payments_invoice_idx ON payments (invoice_id);

CREATE TABLE checks (
    check_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    invoice_id   BIGINT NOT NULL REFERENCES invoices (invoice_id),
    check_number BIGINT NOT NULL CONSTRAINT checks_number_positive CHECK (check_number > 0),
    check_amount NUMERIC(15, 2) NOT NULL CONSTRAINT checks_amount_positive CHECK (check_amount > 0),
    check_status TEXT NOT NULL DEFAULT 'pending'
                 CONSTRAINT checks_status_valid CHECK (check_status IN ('pending', 'cleared', 'bounced', 'cancelled')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX checks_invoice_idx ON checks (invoice_id);
CREATE INDEX checks_status_idx ON checks (check_status);

CREATE TABLE sms_messages (
    message_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id    BIGINT NOT NULL REFERENCES customers (customer_id),
    phone          VARCHAR(20) NOT NULL,            -- number used at send time (snapshot)
    body           TEXT NOT NULL CONSTRAINT sms_body_not_empty CHECK (length(btrim(body)) > 0),
    message_status TEXT NOT NULL DEFAULT 'queued'
                   CONSTRAINT sms_status_valid CHECK (message_status IN ('queued', 'sent', 'failed')),
    provider_ref   TEXT,
    error_text     TEXT,
    created_by     BIGINT REFERENCES users (user_id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sms_customer_idx ON sms_messages (customer_id);
CREATE INDEX sms_status_idx ON sms_messages (message_status);

CREATE TRIGGER customers_updated    BEFORE UPDATE ON customers    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER users_updated        BEFORE UPDATE ON users        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER invoices_updated     BEFORE UPDATE ON invoices     FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER payments_updated     BEFORE UPDATE ON payments     FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER checks_updated       BEFORE UPDATE ON checks       FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER sms_messages_updated BEFORE UPDATE ON sms_messages FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Paid / remaining are always derived from payments, never stored.
CREATE VIEW invoice_balances AS
SELECT i.*,
       COALESCE(p.paid, 0)::NUMERIC(15, 2)                      AS paid_amount,
       (i.total_amount - COALESCE(p.paid, 0))::NUMERIC(15, 2)   AS remaining_amount
FROM invoices i
LEFT JOIN (SELECT invoice_id, SUM(amount) AS paid FROM payments GROUP BY invoice_id) p USING (invoice_id);
