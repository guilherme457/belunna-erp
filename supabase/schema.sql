CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  sku TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL,
  cost_price NUMERIC(10,2) NOT NULL DEFAULT 0,
  sale_price NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  size TEXT NOT NULL,
  color TEXT NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  UNIQUE(product_id, size, color)
);

CREATE TABLE IF NOT EXISTS cash_registers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  status TEXT NOT NULL CHECK (status IN ('open', 'closed')) DEFAULT 'open',
  opening_balance NUMERIC(10,2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(10,2) NOT NULL DEFAULT 0,
  opened_at TIMESTAMPTZ DEFAULT now(),
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cash_register_id UUID REFERENCES cash_registers(id),
  subtotal NUMERIC(10,2) NOT NULL,
  discount NUMERIC(10,2) NOT NULL DEFAULT 0,
  total NUMERIC(10,2) NOT NULL,
  payment_method TEXT NOT NULL,
  amount_received NUMERIC(10,2),
  change_amount NUMERIC(10,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID REFERENCES sales(id) ON DELETE CASCADE,
  variant_id UUID REFERENCES product_variants(id),
  quantity INTEGER NOT NULL,
  unit_price NUMERIC(10,2) NOT NULL,
  unit_cost NUMERIC(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS financial_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL CHECK (type IN ('in', 'out')),
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('paid', 'pending')) DEFAULT 'paid',
  due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  sale_id UUID REFERENCES sales(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE OR REPLACE FUNCTION finalizar_venda_pdv(
  p_register_id UUID,
  p_subtotal NUMERIC,
  p_discount NUMERIC,
  p_total NUMERIC,
  p_payment_method TEXT,
  p_amount_received NUMERIC,
  p_change_amount NUMERIC,
  p_items JSONB
) RETURNS UUID AS $$
DECLARE
  v_sale_id UUID;
  v_item JSONB;
  v_current_stock INT;
BEGIN
  INSERT INTO sales (cash_register_id, subtotal, discount, total, payment_method, amount_received, change_amount)
  VALUES (p_register_id, p_subtotal, p_discount, p_total, p_payment_method, p_amount_received, p_change_amount)
  RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    SELECT stock INTO v_current_stock
    FROM product_variants
    WHERE id = (v_item->>'variant_id')::UUID
    FOR UPDATE;

    IF v_current_stock < (v_item->>'qty')::INT THEN
      RAISE EXCEPTION 'Estoque insuficiente para a variação %', (v_item->>'variant_id');
    END IF;

    UPDATE product_variants
    SET stock = stock - (v_item->>'qty')::INT
    WHERE id = (v_item->>'variant_id')::UUID;

    INSERT INTO sale_items (sale_id, variant_id, quantity, unit_price, unit_cost)
    VALUES (
      v_sale_id,
      (v_item->>'variant_id')::UUID,
      (v_item->>'qty')::INT,
      (v_item->>'price')::NUMERIC,
      (v_item->>'cost')::NUMERIC
    );
  END LOOP;

  UPDATE cash_registers
  SET current_balance = current_balance + p_total
  WHERE id = p_register_id;

  INSERT INTO financial_transactions (type, description, category, amount, status, due_date, sale_id)
  VALUES ('in', 'Venda PDV #' || LEFT(v_sale_id::TEXT, 8), 'Vendas Loja', p_total, 'paid', CURRENT_DATE, v_sale_id);

  RETURN v_sale_id;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash_registers ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acesso total equipe Belunna" ON products;
CREATE POLICY "Acesso total equipe Belunna" ON products FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso total equipe Belunna" ON product_variants;
CREATE POLICY "Acesso total equipe Belunna" ON product_variants FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso total equipe Belunna" ON cash_registers;
CREATE POLICY "Acesso total equipe Belunna" ON cash_registers FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso total equipe Belunna" ON sales;
CREATE POLICY "Acesso total equipe Belunna" ON sales FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso total equipe Belunna" ON sale_items;
CREATE POLICY "Acesso total equipe Belunna" ON sale_items FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso total equipe Belunna" ON financial_transactions;
CREATE POLICY "Acesso total equipe Belunna" ON financial_transactions FOR ALL TO authenticated USING (true) WITH CHECK (true);
