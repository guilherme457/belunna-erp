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
  MessageCircle,
  RotateCcw,
  History,
  Split,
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

interface CashRegister {
  id: string;
  status: string;
  opening_balance: number;
  current_balance: number;
}

interface RecentSale {
  id: string;
  created_at: string;
  total: number;
  payment_method: string;
}

interface PaymentSplitLine {
  method: string;
  amount: number;
}

interface ReceiptData {
  id: string;
  date: string;
  customerName: string;
  customerPhone: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  total: number;
  paymentSummary: string;
  payments: PaymentSplitLine[];
  received: number;
  change: number;
}

type ReceiptFormat = '80mm' | '58mm' | 'a4';

const PAYMENT_METHODS = ['PIX', 'Crédito', 'Débito', 'Dinheiro'];

export default function PdvPage() {
  const supabase = createClient();

  const [products, setProducts] = useState<Product[]>([]);
  const [register, setRegister] = useState<CashRegister | null>(null);
  const [recentSales, setRecentSales] = useState<RecentSale[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reversingId, setReversingId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountType, setDiscountType] = useState<'R$' | '%'>('R$');
  const [discountValue, setDiscountValue] = useState<string>('');

  // Pagamento 1 + Pagamento 2 (opcional)
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [splitPayment, setSplitPayment] = useState(false);
  const [amount1Input, setAmount1Input] = useState<string>('');
  const [paymentMethod2, setPaymentMethod2] = useState('Dinheiro');
  const [amount2Input, setAmount2Input] = useState<string>('');

  const [amountReceived, setAmountReceived] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const [openingInput, setOpeningInput] = useState('150.00');
  const [movementType, setMovementType] = useState<'sangria' | 'suprimento'>('sangria');
  const [movementAmount, setMovementAmount] = useState('');
  const [movementReason, setMovementReason] = useState('');
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [receiptFormat, setReceiptFormat] = useState<ReceiptFormat>('80mm');

  useEffect(() => {
    loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadInitialData() {
    const [{ data: prods }, { data: reg }, { data: sales }] = await Promise.all([
      supabase.from('products').select('*, product_variants(*)').order('name'),
      supabase.from('cash_registers').select('*').eq('status', 'open').maybeSingle(),
      supabase
        .from('sales')
        .select('id, created_at, total, payment_method')
        .order('created_at', { ascending: false })
        .limit(15),
    ]);
    if (prods) setProducts(prods as Product[]);
    setRegister((reg as CashRegister | null) ?? null);
    setRecentSales((sales as RecentSale[]) ?? []);
  }

  async function handleReverseSale(sale: RecentSale) {
    const ok = confirm(
      `Estornar venda #${sale.id.slice(0, 8)} (${formatBRL(
        Number(sale.total)
      )})?\n\nAs peças voltarão para o estoque e o valor será removido do financeiro e do caixa.`
    );
    if (!ok) return;

    setReversingId(sale.id);
    const { error } = await supabase.rpc('estornar_venda_pdv', {
      p_sale_id: sale.id,
    });
    setReversingId(null);

    if (error) {
      alert('Erro ao estornar venda: ' + error.message);
      return;
    }

    await loadInitialData();
  }

  async function handleReverseAllRecent() {
    if (recentSales.length === 0) return;
    const ok = confirm(
      `Deseja estornar TODAS as ${recentSales.length} venda(s) listadas?\n\nTodas as peças voltarão para o estoque e os lançamentos serão apagados.`
    );
    if (!ok) return;

    setReversingId('ALL');
    for (const sale of recentSales) {
      const { error } = await supabase.rpc('estornar_venda_pdv', {
        p_sale_id: sale.id,
      });
      if (error) {
        alert(`Erro ao estornar #${sale.id.slice(0, 8)}: ${error.message}`);
        break;
      }
    }
    setReversingId(null);
    await loadInitialData();
  }

  async function handleOpenRegister() {
    const val = parseFloat(openingInput) || 0;
    const { data, error } = await supabase
      .from('cash_registers')
      .insert({ status: 'open', opening_balance: val, current_balance: val })
      .select()
      .single();

    if (!error && data) setRegister(data as CashRegister);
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

      setRegister(updatedReg as CashRegister);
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
    discountType === '%'
      ? Math.min(subtotal, (subtotal * rawDisc) / 100)
      : Math.min(subtotal, rawDisc);
  const total = Math.max(0, subtotal - discountAmount);

  function handleToggleSplit() {
    if (!splitPayment) {
      const half = Number((total / 2).toFixed(2));
      const rest = Number(Math.max(0, total - half).toFixed(2));
      setAmount1Input(total > 0 ? half.toFixed(2) : '');
      setAmount2Input(total > 0 ? rest.toFixed(2) : '');
      const nextMethod = paymentMethod === 'Dinheiro' ? 'PIX' : 'Dinheiro';
      setPaymentMethod2(nextMethod);
      setSplitPayment(true);
    } else {
      setSplitPayment(false);
      setAmount1Input('');
      setAmount2Input('');
    }
  }

  function handleAmount1Change(valStr: string) {
    setAmount1Input(valStr);
    const parsed1 = parseFloat(valStr);
    if (!isNaN(parsed1)) {
      const rest = Math.max(0, Number((total - parsed1).toFixed(2)));
      setAmount2Input(rest.toFixed(2));
    } else {
      setAmount2Input('');
    }
  }

  function handleAmount2Change(valStr: string) {
    setAmount2Input(valStr);
    const parsed2 = parseFloat(valStr);
    if (!isNaN(parsed2)) {
      const rest = Math.max(0, Number((total - parsed2).toFixed(2)));
      setAmount1Input(rest.toFixed(2));
    }
  }

  const amount1Num = splitPayment ? Math.max(0, parseFloat(amount1Input) || 0) : total;
  const amount2Num = splitPayment ? Math.max(0, parseFloat(amount2Input) || 0) : 0;
  const splitSum = Number((amount1Num + amount2Num).toFixed(2));
  const splitDiff = Number((total - splitSum).toFixed(2));

  const hasCash =
    paymentMethod === 'Dinheiro' || (splitPayment && paymentMethod2 === 'Dinheiro');
  const cashDue = !splitPayment
    ? paymentMethod === 'Dinheiro'
      ? total
      : 0
    : (paymentMethod === 'Dinheiro' ? amount1Num : 0) +
      (paymentMethod2 === 'Dinheiro' ? amount2Num : 0);

  const receivedNum = parseFloat(amountReceived) || 0;
  const changeAmount = hasCash && receivedNum > 0 ? Math.max(0, receivedNum - cashDue) : 0;

  async function handleFinishSale() {
    if (!register || cart.length === 0) return;

    if (splitPayment) {
      if (Math.abs(splitDiff) > 0.01) {
        alert(
          `A soma das duas formas (${formatBRL(splitSum)}) precisa ser igual ao total (${formatBRL(
            total
          )}). Diferença: ${formatBRL(splitDiff)}.`
        );
        return;
      }
      if (paymentMethod === paymentMethod2) {
        alert('Escolha duas formas de pagamento diferentes para dividir a venda.');
        return;
      }
    }

    if (hasCash && receivedNum > 0 && receivedNum < cashDue) {
      alert(
        `Valor recebido em dinheiro (${formatBRL(receivedNum)}) é menor que a parte em dinheiro (${formatBRL(
          cashDue
        )}).`
      );
      return;
    }

    setLoading(true);
    const payloadItems = cart.map((c) => ({
      variant_id: c.variantId,
      qty: c.qty,
      price: c.price,
      cost: c.cost,
    }));

    const paymentsList: PaymentSplitLine[] = splitPayment
      ? [
          ...(amount1Num > 0 ? [{ method: paymentMethod, amount: amount1Num }] : []),
          ...(amount2Num > 0 ? [{ method: paymentMethod2, amount: amount2Num }] : []),
        ]
      : [{ method: paymentMethod, amount: total }];

    const paymentSummary = splitPayment
      ? paymentsList.map((p) => `${p.method} ${formatBRL(p.amount)}`).join(' + ')
      : paymentMethod;

    const { data: saleId, error } = await supabase.rpc('finalizar_venda_pdv', {
      p_register_id: register.id,
      p_subtotal: subtotal,
      p_discount: discountAmount,
      p_total: total,
      p_payment_method: paymentSummary,
      p_payment_method_2: splitPayment ? paymentMethod2 : null,
      p_amount_2: splitPayment ? amount2Num : 0,
      p_amount_received: hasCash && receivedNum > 0 ? receivedNum : total,
      p_change_amount: changeAmount,
      p_items: payloadItems,
    });

    setLoading(false);

    if (error) {
      alert('Erro ao registrar venda: ' + error.message);
      return;
    }

    setReceiptData({
      id: String(saleId || Date.now()),
      date: new Date().toLocaleString('pt-BR'),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      items: [...cart],
      subtotal,
      discount: discountAmount,
      total,
      paymentSummary,
      payments: paymentsList,
      received: hasCash && receivedNum > 0 ? receivedNum : total,
      change: changeAmount,
    });

    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscountValue('');
    setSplitPayment(false);
    setAmount1Input('');
    setAmount2Input('');
    setAmountReceived('');
    loadInitialData();
  }

  function handleSendWhatsApp(data: ReceiptData) {
    const paymentLines =
      data.payments.length > 1
        ? [
            '*Pagamentos:*',
            ...data.payments.map((p) => `• ${p.method}: ${formatBRL(p.amount)}`),
          ]
        : [`Pagamento: *${data.paymentSummary}*`];

    const lines = [
      '*BELUNNA — COMPROVANTE DE VENDA*',
      '_Documento não fiscal_',
      `Pedido: *#${String(data.id).slice(0, 8)}*`,
      `Data: ${data.date}`,
      ...(data.customerName ? [`Cliente: ${data.customerName}`] : []),
      '',
      '*Itens:*',
      ...data.items.map(
        (item) =>
          `• ${item.qty}x ${item.productName} (${item.size}/${item.color}) — ${formatBRL(
            item.price * item.qty
          )}`
      ),
      '',
      ...(data.discount > 0
        ? [`Subtotal: ${formatBRL(data.subtotal)}`, `Desconto: -${formatBRL(data.discount)}`]
        : []),
      `*Total: ${formatBRL(data.total)}*`,
      ...paymentLines,
      ...(data.change > 0 ? [`Troco: ${formatBRL(data.change)}`] : []),
      '',
      'Obrigada por escolher a Belunna! Trocas em até 7 dias com etiqueta fixada.',
    ];

    const digits = data.customerPhone.replace(/\D/g, '');
    const phoneWithCountry =
      digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
    const encodedText = encodeURIComponent(lines.join('\n'));
    const url = phoneWithCountry
      ? `https://wa.me/${phoneWithCountry}?text=${encodedText}`
      : `https://wa.me/?text=${encodedText}`;

    window.open(url, '_blank', 'noopener,noreferrer');
  }

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase())
  );

  const formatBRL = (val: number) =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const printWidthMm =
    receiptFormat === '58mm' ? '52mm' : receiptFormat === '80mm' ? '74mm' : '180mm';
  const printFontSize = receiptFormat === '58mm' ? '9.5px' : '11.5px';

  return (
    <>
      <style jsx global>{`
        @media print {
          @page {
            size: ${receiptFormat === '58mm'
              ? '58mm auto'
              : receiptFormat === '80mm'
              ? '80mm auto'
              : 'A4 portrait'};
            margin: ${receiptFormat === 'a4' ? '12mm' : '3mm'};
          }
          html,
          body {
            background: white !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .pdv-screen-only,
          .receipt-actions-only {
            display: none !important;
          }
          .receipt-modal-backdrop {
            position: static !important;
            background: transparent !important;
            padding: 0 !important;
            display: block !important;
          }
          .receipt-modal-card {
            box-shadow: none !important;
            border-radius: 0 !important;
            max-width: none !important;
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          #belunna-receipt {
            width: ${printWidthMm} !important;
            max-width: 100% !important;
            margin: 0 auto !important;
            color: black !important;
            font-size: ${printFontSize} !important;
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      <div className="pdv-screen-only space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-stone-200 shadow-sm">
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-xl ${
                register ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
              }`}
            >
              {register ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <h1 className="text-lg font-semibold text-stone-900">Frente de Caixa — Belunna</h1>
              <p className="text-xs text-stone-500">
                {register
                  ? `Caixa Aberto • Saldo em Gaveta/Turno: ${formatBRL(
                      Number(register.current_balance)
                    )}`
                  : 'Caixa Fechado • Abra o turno para iniciar as vendas'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                loadInitialData();
                setHistoryOpen(true);
              }}
              className="px-3.5 py-2 border border-stone-300 text-stone-700 bg-white text-sm font-medium rounded-xl hover:bg-stone-50 transition flex items-center gap-1.5"
            >
              <History className="w-4 h-4" />
              <span>Vendas / Estornar ({recentSales.length})</span>
            </button>

            {!register ? (
              <>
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
              </>
            ) : (
              <button
                onClick={handleCloseRegister}
                className="px-4 py-2 border border-rose-200 text-rose-700 bg-rose-50/50 text-sm font-medium rounded-xl hover:bg-rose-100 transition"
              >
                Fechar Caixa
              </button>
            )}
          </div>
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

        <div
          className={`grid grid-cols-1 lg:grid-cols-12 gap-6 ${
            !register ? 'opacity-50 pointer-events-none' : ''
          }`}
        >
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
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full ${
                          totalStock > 0
                            ? 'bg-stone-100 text-stone-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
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
                <span className="text-xs text-stone-500">
                  {cart.reduce((s, i) => s + i.qty, 0)} peça(s)
                </span>
              </div>

              <div className="divide-y divide-stone-100 max-h-64 overflow-y-auto my-2">
                {cart.length === 0 ? (
                  <p className="text-sm text-stone-400 text-center py-10">
                    Selecione uma peça ao lado para adicionar à sacola.
                  </p>
                ) : (
                  cart.map((item) => (
                    <div
                      key={item.variantId}
                      className="py-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-stone-900 truncate">
                          {item.productName}
                        </p>
                        <p className="text-xs text-stone-500">
                          Tam: {item.size} • Cor: {item.color} • {formatBRL(item.price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => updateQty(item.variantId, -1)}
                          className="p-1 rounded-lg bg-stone-100 hover:bg-stone-200"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-xs font-semibold w-5 text-center">{item.qty}</span>
                        <button
                          onClick={() => updateQty(item.variantId, 1)}
                          className="p-1 rounded-lg bg-stone-100 hover:bg-stone-200"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => updateQty(item.variantId, -item.qty)}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg ml-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-stone-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nome do cliente (comanda)"
                  className="text-xs border border-stone-300 rounded-xl px-3 py-2 bg-stone-50/60 focus:outline-none focus:border-stone-900"
                />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="WhatsApp (ex: 65999999999)"
                  className="text-xs border border-stone-300 rounded-xl px-3 py-2 bg-stone-50/60 focus:outline-none focus:border-stone-900"
                />
              </div>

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

              {/* Forma de pagamento principal */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-stone-600">
                    {splitPayment ? '1ª Forma de Pagamento' : 'Forma de Pagamento'}
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleSplit}
                    className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border flex items-center gap-1 transition ${
                      splitPayment
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    <Split className="w-3 h-3" />
                    {splitPayment ? 'Usar 1 forma' : 'Dividir em 2 formas'}
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {PAYMENT_METHODS.map((method) => (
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
              </div>

              {/* Segunda forma de pagamento quando dividido */}
              {splitPayment && (
                <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-stone-600">Valor na 1ª ({paymentMethod}):</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={amount1Input}
                      onChange={(e) => handleAmount1Change(e.target.value)}
                      placeholder="0,00"
                      className="w-28 text-right border border-stone-300 rounded-lg px-2.5 py-1 bg-white font-medium"
                    />
                  </div>

                  <div className="pt-1.5 border-t border-stone-200 space-y-1.5">
                    <span className="text-stone-600 block">2ª Forma de Pagamento</span>
                    <div className="grid grid-cols-4 gap-1">
                      {PAYMENT_METHODS.map((method) => (
                        <button
                          key={method}
                          type="button"
                          onClick={() => setPaymentMethod2(method)}
                          className={`py-1.5 text-[11px] font-medium rounded-lg border transition ${
                            paymentMethod2 === method
                              ? 'bg-stone-800 text-white border-stone-800'
                              : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          {method}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-stone-600">Valor na 2ª ({paymentMethod2}):</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={amount2Input}
                      onChange={(e) => handleAmount2Change(e.target.value)}
                      placeholder="0,00"
                      className="w-28 text-right border border-stone-300 rounded-lg px-2.5 py-1 bg-white font-medium"
                    />
                  </div>

                  {Math.abs(splitDiff) > 0.01 && (
                    <p className="text-[11px] text-rose-600 font-medium">
                      Soma atual: {formatBRL(splitSum)} (faltam/excedem {formatBRL(splitDiff)})
                    </p>
                  )}
                </div>
              )}

              {hasCash && (
                <div className="flex items-center justify-between bg-stone-50 p-2.5 rounded-xl text-xs">
                  <span className="text-stone-600">
                    Recebido em Dinheiro (devido: {formatBRL(cashDue)}):
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={amountReceived}
                    onChange={(e) => setAmountReceived(e.target.value)}
                    placeholder={cashDue.toFixed(2)}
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
                {hasCash && receivedNum > 0 && (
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
                <button
                  onClick={() => setSelectedProduct(null)}
                  className="p-1 text-stone-400 hover:text-stone-700"
                >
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

        {historyOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <div>
                  <h3 className="font-semibold text-stone-900">Vendas Recentes &amp; Estorno</h3>
                  <p className="text-xs text-stone-500">
                    Desfaz simulações ou vendas e devolve as peças ao estoque
                  </p>
                </div>
                <button
                  onClick={() => setHistoryOpen(false)}
                  className="p-1 text-stone-400 hover:text-stone-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {recentSales.length === 0 ? (
                <p className="text-sm text-stone-400 text-center py-8">
                  Nenhuma venda registrada no momento.
                </p>
              ) : (
                <>
                  <div className="divide-y divide-stone-100 max-h-80 overflow-y-auto">
                    {recentSales.map((sale) => (
                      <div
                        key={sale.id}
                        className="py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-stone-900">
                            Venda #{sale.id.slice(0, 8)} • {formatBRL(Number(sale.total))}
                          </p>
                          <p className="text-stone-500">
                            {new Date(sale.created_at).toLocaleString('pt-BR')} •{' '}
                            {sale.payment_method}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={reversingId !== null}
                          onClick={() => handleReverseSale(sale)}
                          className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 font-medium hover:bg-rose-100 disabled:opacity-40 flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {reversingId === sale.id ? 'Estornando...' : 'Estornar'}
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={reversingId !== null}
                      onClick={handleReverseAllRecent}
                      className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 disabled:opacity-40 flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {reversingId === 'ALL' ? 'Resetando...' : 'Resetar Todas Listadas'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setHistoryOpen(false)}
                      className="px-4 py-2 rounded-xl bg-stone-100 text-stone-700 text-xs font-medium hover:bg-stone-200"
                    >
                      Fechar
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {receiptData && (
        <div className="receipt-modal-backdrop fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="receipt-modal-card bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <div className="receipt-actions-only flex items-center justify-between gap-2 pb-2 border-b border-stone-100">
              <span className="text-[11px] font-medium text-stone-500">Proporção:</span>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: '80mm', label: '80mm' },
                    { id: '58mm', label: '58mm' },
                    { id: 'a4', label: 'A4' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setReceiptFormat(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                      receiptFormat === opt.id
                        ? 'bg-stone-900 text-white'
                        : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              id="belunna-receipt"
              style={{
                maxWidth:
                  receiptFormat === '58mm'
                    ? '220px'
                    : receiptFormat === '80mm'
                    ? '295px'
                    : '100%',
              }}
              className="mx-auto space-y-3 text-stone-900"
            >
              <div className="text-center space-y-1 border-b border-dashed border-stone-300 pb-3">
                <h2 className="text-lg font-bold tracking-[0.2em] uppercase">BELUNNA</h2>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                  Comprovante de Venda • Sem Valor Fiscal
                </p>
                <p className="text-xs text-stone-600">
                  Comanda #{String(receiptData.id).slice(0, 8)}
                </p>
                <p className="text-[11px] text-stone-400">{receiptData.date}</p>
                {receiptData.customerName && (
                  <p className="text-xs font-medium text-stone-700 pt-1">
                    Cliente: {receiptData.customerName}
                  </p>
                )}
              </div>

              <div className="space-y-2 text-xs border-b border-dashed border-stone-300 pb-3">
                {receiptData.items.map((item) => (
                  <div key={item.variantId} className="flex justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium leading-tight">
                        {item.qty}x {item.productName}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {item.sku} • Tam: {item.size} • Cor: {item.color}
                      </p>
                    </div>
                    <span className="font-semibold shrink-0">
                      {formatBRL(item.price * item.qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-stone-500">
                  <span>Subtotal</span>
                  <span>{formatBRL(receiptData.subtotal)}</span>
                </div>
                {receiptData.discount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Desconto</span>
                    <span>- {formatBRL(receiptData.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-stone-900 pt-1 border-t border-stone-100">
                  <span>Total</span>
                  <span>{formatBRL(receiptData.total)}</span>
                </div>
                {receiptData.payments.length > 1 ? (
                  <div className="pt-1 space-y-0.5 text-[11px] text-stone-600">
                    {receiptData.payments.map((p, i) => (
                      <div key={i} className="flex justify-between">
                        <span>{p.method}</span>
                        <span>{formatBRL(p.amount)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex justify-between text-[11px] text-stone-600 pt-0.5">
                    <span>Pagamento</span>
                    <span>{receiptData.paymentSummary}</span>
                  </div>
                )}
                {receiptData.change > 0 && (
                  <div className="flex justify-between text-stone-500">
                    <span>Troco</span>
                    <span>{formatBRL(receiptData.change)}</span>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-center text-stone-500 pt-2 border-t border-dashed border-stone-300 leading-relaxed">
                Obrigada por escolher a Belunna!
                <br />
                Trocas em até 7 dias com etiqueta fixada na peça.
              </p>
            </div>

            <div className="receipt-actions-only space-y-2 pt-1">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="py-2.5 px-3 border border-stone-300 text-stone-800 rounded-xl text-xs font-medium hover:bg-stone-50 flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-4 h-4" /> Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => handleSendWhatsApp(receiptData)}
                  className="py-2.5 px-3 bg-emerald-600 text-white rounded-xl text-xs font-medium hover:bg-emerald-700 flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" /> WhatsApp
                </button>
              </div>

              <button
                type="button"
                onClick={() => setReceiptData(null)}
                className="w-full py-2.5 bg-stone-900 text-white rounded-xl text-xs font-medium hover:bg-stone-800"
              >
                Nova Venda
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
