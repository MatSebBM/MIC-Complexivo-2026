ALTER TABLE expenses ADD COLUMN IF NOT EXISTS approval_status varchar(30) NOT NULL DEFAULT 'PENDIENTE'
    CHECK (approval_status IN ('PENDIENTE','APROBADO','RECHAZADO'));
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS required_approval_role varchar(100);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS approved_by varchar(150);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS approved_at timestamp(6);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS president_signed_by varchar(150);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS treasurer_or_admin_signed_by varchar(150);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS payment_method varchar(30) NOT NULL DEFAULT 'TRANSFERENCIA';
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS expense_number varchar(50);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS check_number varchar(50);

CREATE UNIQUE INDEX IF NOT EXISTS uq_expenses_conjunto_invoice
    ON expenses (conjunto_id, invoice_number)
    WHERE conjunto_id IS NOT NULL AND invoice_number IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_expenses_conjunto_number
    ON expenses (conjunto_id, expense_number)
    WHERE conjunto_id IS NOT NULL AND expense_number IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_expenses_conjunto_check
    ON expenses (conjunto_id, check_number)
    WHERE conjunto_id IS NOT NULL AND check_number IS NOT NULL;
