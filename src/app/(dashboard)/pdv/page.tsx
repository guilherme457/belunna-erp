'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  Search,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Lock,
  Unlock,
  CheckCircle2,
  Printer,
  X,
} from 'lucide-react';

interface Variant {
  id: string;
  size: string;
  color: string;
  stock: number;
}

interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  cost_price: number;
  sale_price: number;
  product_variants: Variant[];
}

interface CartItem {
  variantId: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  price: number;
  cost: number;
  qty: number;
  maxStock: number;
}

export default function PdvPage() {
  const supabase = createClient();

  const [products, setProducts] = useState<Product[]>([]);
  const [register, setRegister] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [discountType, setDiscountType] = useState<'R$' | '%'>('R$');
  const [discountValue, setDiscountValue] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [amountReceived, setAmountReceived] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const [openingInput, setOpeningInput] = useState('150.00');
  const [movementType, setMovementType] = useState<'sangria' | 'suprimento'>('sangria');
  const [movementAmount, setMovementAmount] = useState('');
  const [movementReason, setMovementReason] = useState('');
  const [receiptData, setReceiptData] = useState<any>(null);

  useEffect(() => {
    loadInitialData();
  }, []);

  async function loadInitialData() {
    const [{ data: prods }, { data: reg }] = await Promise.all([
      supabase.from('products').select('*, product_variants(*)').order('name'),
      supabase.from('cash_registers').select('*').eq('status', 'open').maybeSingle(),
    ]);
    if (prods) setProducts(prods);
    setRegister(reg);
  }

  async function handleOpenRegister() {
    const val = parseFloat(openingInput) || 0;
    const { data, error } = await supabase
      .from('cash_registers')
      .insert({ status: 'open', opening_balance: val, current_balance: val })
      .select()
      .single();

    if (!error && data) setRegister(data);
  }

  async function handleCloseRegister() {
    if (!register) return;
    await supabase
      .from('cash_registers')
      .update({ status: 'closed', closed_at: new Date().toISOString() })
      .eq('id', register.id);
    setRegister(null);
    setCart([]);
  }

  async function handleCashMovement(e: React.FormEvent) {
    e.preventDefault();
    if (!register) return;
    const val = parseFloat(movementAmount);
    if (isNaN(val) || val <= 0) return;

    const delta = movementType === 'sangria' ? -val : val;
    const nextBalance = Number(register.current_balance) + delta;

    const { data: updatedReg, error } = await supabase
      .from('cash_registers')
      .update({ current_balance: nextBalance })
      .eq('id', register.id)
      .select()
      .single();

    if (!error && updatedReg) {
      await supabase.from('financial_transactions').insert({
        type: movementType === 'sangria' ? 'out' : 'in',
        description:
          movementReason.trim() ||
          (movementType === 'sangria' ? 'Sangria de Caixa' : 'Suprimento de Caixa'),
        category: 'Caixa PDV',
        amount: val,
        status: 'paid',
        due_date: new Date().toISOString().slice(0, 10),
      });

      setRegister(updatedReg);
      setMovementAmount('');
      setMovementReason('');
    }
  }

  function addToCart(product: Product, variant: Variant) {
    if (variant.stock <= 0) return;

    setCart((prev) => {
      const existing = prev.find((item) => item.variantId === variant.id);
      if (existing) {
        if (existing.qty >= variant.stock) return prev;
        return prev.map((item) =>
          item.variantId === variant.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [
        ...prev,
        {
          variantId: variant.id,
          productName: product.name,
          sku: product.sku,
          size: variant.size,
          color: variant.color,
          price: Number(product.sale_price),
          cost: Number(product.cost_price),
          qty: 1,
          maxStock: variant.stock,
        },
      ];
    });
    setSelectedProduct(null);
  }

  function updateQty(variantId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.variantId !== variantId) return item;
          const nextQty = item.qty + delta;
          if (nextQty > item.maxStock) return item;
          return { ...item, qty: nextQty };
        })
        .filter((item) => item.qty > 0)
    );
  }

  const subtotal = cart.reduce((acc, item) => acc + item.price * item.qty, 0);
  const rawDisc = parseFloat(discountValue) || 0;
  const discountAmount =
    discountType === '%' ? Math.min(subtotal, (subtotal * rawDisc) / 100) : Math.min(subtotal, rawDisc);
  const total = Math.max(0, subtotal - discountAmount);
  const receivedNum = parseFloat(amountReceived) || 0;
  const changeAmount = paymentMethod === 'Dinheiro' ? Math.max(0, receivedNum - total) : 0;

  async function handleFinishSale() {
    if (!register || cart.length === 0) return;
    if (paymentMethod === 'Dinheiro' && receivedNum < total) {
      alert('Valor recebido em dinheiro é menor que o total da venda.');
      return;
    }

    setLoading(true);
    const payloadItems = cart.map((c) => ({
      variant_id: c.variantId,
      qty: c.qty,
      price: c.price,
      cost: c.cost,
    }));

    const { data: saleId, error } = await supabase.rpc('finalizar_venda_pdv', {
      p_register_id: register.id,
      p_subtotal: subtotal,
      p_discount: discountAmount,
      p_total: total,
      p_payment_method: paymentMethod,
      p_amount_received: paymentMethod === 'Dinheiro' ? receivedNum : total,
      p_change_amount: changeAmount,
      p_items: payloadItems,
    });

    setLoading(false);

    if (error) {
      alert('Erro ao registrar venda: ' + error.message);
      return;
    }

    setReceiptData({
      id: saleId,
      date: new Date().toLocaleString('pt-BR'),
      items: [...cart],
      subtotal,
      discount: discountAmount,
      total,
      paymentMethod,
      received: paymentMethod === 'Dinheiro' ? receivedNum : total,
      change: changeAmount,
    });

    setCart([]);
    setDiscountValue('');
    setAmountReceived('');
    loadInitialData();
  }

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase())
  );

  const formatBRL = (val: number) =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-stone-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-xl ${register ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
            {register ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="text-lg font-semibold text-stone-900">Frente de Caixa — Belunna</h1>
            <p className="text-xs text-stone-500">
              {register
                ? `Caixa Aberto • Saldo em Gaveta/Turno: ${formatBRL(Number(register.current_balance))}`
                : 'Caixa Fechado • Abra o turno para iniciar as vendas'}
            </p>
          </div>
        </div>

        {!register ? (
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="0.01"
              value={openingInput}
              onChange={(e) => setOpeningInput(e.target.value)}
              placeholder="Fundo de troco"
              className="w-32 px-3 py-2 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-stone-900"
            />
            <button
              onClick={handleOpenRegister}
              className="px-4 py-2 bg-stone-900 text-white text-sm font-medium rounded-xl hover:bg-stone-800 transition"
            >
              Abrir Caixa
            </button>
          </div>
        ) : (
          <button
            onClick={handleCloseRegister}
            className="px-4 py-2 border border-rose-200 text-rose-700 bg-rose-50/50 text-sm font-medium rounded-xl hover:bg-rose-100 transition"
          >
            Fechar Caixa
          </button>
        )}
      </div>

      {register && (
        <form
          onSubmit={handleCashMovement}
          className="flex flex-wrap items-center gap-2 bg-white px-4 py-3 rounded-2xl border border-stone-200 text-xs"
        >
          <span className="font-semibold text-stone-700 mr-1">Movimentação:</span>
          <select
            value={movementType}
            onChange={(e) => setMovementType(e.target.value as 'sangria' | 'suprimento')}
            className="px-3 py-1.5 border border-stone-300 rounded-xl bg-stone-50"
          >
            <option value="sangria">Sangria (Retirada)</option>
            <option value="suprimento">Suprimento (Entrada)</option>
          </select>
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={movementAmount}
            onChange={(e) => setMovementAmount(e.target.value)}
            placeholder="Valor R$"
            className="w-28 px-3 py-1.5 border border-stone-300 rounded-xl"
          />
          <input
            type="text"
            value={movementReason}
            onChange={(e) => setMovementReason(e.target.value)}
            placeholder="Motivo (opcional)"
            className="flex-1 min-w-[160px] px-3 py-1.5 border border-stone-300 rounded-xl"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 bg-stone-900 text-white font-medium rounded-xl hover:bg-stone-800 transition"
          >
            Registrar
          </button>
        </form>
      )}

      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-6 ${!register ? 'opacity-50 pointer-events-none' : ''}`}>
        <div className="lg:col-span-7 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar peça por nome ou código SKU..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-stone-200 rounded-xl text-sm focus:outline-none focus:border-stone-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[65vh] overflow-y-auto pr-1">
            {filteredProducts.map((product) => {
              const totalStock = product.product_variants.reduce((s, v) => s + v.stock, 0);
              return (
                <button
                  key={product.id}
                  onClick={() => setSelectedProduct(product)}
                  disabled={totalStock === 0}
                  className="text-left p-4 bg-white border border-stone-200 rounded-2xl hover:border-stone-900 transition disabled:opacity-40 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-stone-400 mb-1">
                      <span>{product.sku}</span>
                      <span>{product.category}</span>
                    </div>
                    <h3 className="font-medium text-stone-900 line-clamp-1">{product.name}</h3>
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-base font-semibold text-stone-900">
                      {formatBRL(Number(product.sale_price))}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${totalStock > 0 ? 'bg-stone-100 text-stone-700' : 'bg-rose-100 text-rose-700'}`}>
                      {totalStock} un.
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2 font-semibold text-stone-900">
                <ShoppingBag className="w-4 h-4" />
                <span>Sacola de Venda</span>
              </div>
              <span className="text-xs text-stone-500">{cart.reduce((s, i) => s + i.qty, 0)} peça(s)</span>
            </div>

            <div className="divide-y divide-stone-100 max-h-64 overflow-y-auto my-2">
              {cart.length === 0 ? (
                <p className="text-sm text-stone-400 text-center py-10">
                  Selecione uma peça ao lado para adicionar à sacola.
                </p>
              ) : (
                cart.map((item) => (
                  <div key={item.variantId} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-stone-900 truncate">{item.productName}</p>
                      <p className="text-xs text-stone-500">
                        Tam: {item.size} • Cor: {item.color} • {formatBRL(item.price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => updateQty(item.variantId, -1)} className="p-1 rounded-lg bg-stone-100 hover:bg-stone-200">
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-semibold w-5 text-center">{item.qty}</span>
                      <button onClick={() => updateQty(item.variantId, 1)} className="p-1 rounded-lg bg-stone-100 hover:bg-stone-200">
                        <Plus className="w-3 h-3" />
                      </button>
                      <button onClick={() => updateQty(item.variantId, -item.qty)} className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg ml-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-stone-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-stone-600">Desconto</span>
              <div className="flex items-center gap-1">
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as 'R$' | '%')}
                  className="text-xs border border-stone-300 rounded-lg px-2 py-1.5 bg-stone-50"
                >
                  <option value="R$">R$</option>
                  <option value="%">%</option>
                </select>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  placeholder="0,00"
                  className="w-24 text-right text-xs border border-stone-300 rounded-lg px-2.5 py-1.5"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {['PIX', 'Crédito', 'Débito', 'Dinheiro'].map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`py-2 text-xs font-medium rounded-xl border transition ${
                    paymentMethod === method
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>

            {paymentMethod === 'Dinheiro' && (
              <div className="flex items-center justify-between bg-stone-50 p-2.5 rounded-xl text-xs">
                <span className="text-stone-600">Valor Recebido (R$):</span>
                <input
                  type="number"
                  step="0.01"
                  value={amountReceived}
                  onChange={(e) => setAmountReceived(e.target.value)}
                  placeholder={total.toFixed(2)}
                  className="w-28 text-right border border-stone-300 rounded-lg px-2 py-1 bg-white"
                />
              </div>
            )}

            <div className="space-y-1 text-sm pt-1">
              <div className="flex justify-between text-stone-500 text-xs">
                <span>Subtotal</span>
                <span>{formatBRL(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 text-xs">
                  <span>Desconto</span>
                  <span>- {formatBRL(discountAmount)}</span>
                </div>
              )}
              {paymentMethod === 'Dinheiro' && receivedNum > 0 && (
                <div className="flex justify-between text-stone-600 text-xs">
                  <span>Troco</span>
                  <span>{formatBRL(changeAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-bold text-stone-900 pt-1">
                <span>Total</span>
                <span>{formatBRL(total)}</span>
              </div>
            </div>

            <button
              onClick={handleFinishSale}
              disabled={cart.length === 0 || loading}
              className="w-full py-3 bg-stone-900 text-white font-medium text-sm rounded-xl hover:bg-stone-800 transition disabled:opacity-40 flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {loading ? 'Registrando...' : 'Concluir Venda'}
            </button>
          </div>
        </div>
      </div>

      {selectedProduct && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-stone-900">{selectedProduct.name}</h3>
                <p className="text-xs text-stone-500">Selecione o tamanho e a cor disponível</p>
              </div>
              <button onClick={() => setSelectedProduct(null)} className="p-1 text-stone-400 hover:text-stone-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {selectedProduct.product_variants.map((variant) => (
                <button
                  key={variant.id}
                  disabled={variant.stock <= 0}
                  onClick={() => addToCart(selectedProduct, variant)}
                  className="p-3 border border-stone-200 rounded-xl text-left hover:border-stone-900 disabled:opacity-40 transition"
                >
                  <div className="font-semibold text-sm text-stone-900">
                    {variant.size} — {variant.color}
                  </div>
                  <div className="text-xs text-stone-500 mt-0.5">
                    {variant.stock > 0 ? `${variant.stock} disponíveis` : 'Esgotado'}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {receiptData && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4">
            <div id="belunna-receipt" className="text-center space-y-2 border-b border-dashed border-stone-300 pb-4">
              <h2 className="text-lg font-bold tracking-widest uppercase text-stone-900">BELUNNA</h2>
              <p className="text-xs text-stone-500">Comprovante de Venda • #{String(receiptData.id).slice(0, 8)}</p>
              <p className="text-[11px] text-stone-400">{receiptData.date}</p>
            </div>

            <div className="space-y-2 text-xs border-b border-dashed border-stone-300 pb-4">
              {receiptData.items.map((item: CartItem) => (
                <div key={item.variantId} className="flex justify-between">
                  <span>
                    {item.qty}x {item.productName} ({item.size}/{item.color})
                  </span>
                  <span className="font-medium">{formatBRL(item.price * item.qty)}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-stone-500">
                <span>Subtotal</span>
                <span>{formatBRL(receiptData.subtotal)}</span>
              </div>
              {receiptData.discount > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Desconto</span>
                  <span>- {formatBRL(receiptData.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-stone-900 pt-1">
                <span>Total Pago ({receiptData.paymentMethod})</span>
                <span>{formatBRL(receiptData.total)}</span>
              </div>
              {receiptData.change > 0 && (
                <div className="flex justify-between text-stone-500">
                  <span>Troco</span>
                  <span>{formatBRL(receiptData.change)}</span>
                </div>
              )}
            </div>

            <p className="text-[11px] text-center text-stone-400 pt-1">
              Obrigada por escolher a Belunna! Trocas em até 7 dias com etiqueta fixada.
            </p>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => window.print()}
                className="flex-1 py-2.5 border border-stone-300 text-stone-800 rounded-xl text-xs font-medium hover:bg-stone-50 flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Imprimir
              </button>
              <button
                onClick={() => setReceiptData(null)}
                className="flex-1 py-2.5 bg-stone-900 text-white rounded-xl text-xs font-medium hover:bg-stone-800"
              >
                Nova Venda
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
