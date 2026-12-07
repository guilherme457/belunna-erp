'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import {
  TrendingUp,
  ShoppingBag,
  AlertTriangle,
  Wallet,
  ArrowUpRight,
  Package,
  CreditCard,
  Clock,
  Award,
  Plus,
} from 'lucide-react';

interface Sale {
  id: string;
  total_amount: number;
  payment_method: string;
  created_at: string;
}

interface LowStockItem {
  id: string;
  size: string;
  color: string;
  stock_quantity: number;
  products: {
    name: string;
    sku: string;
  } | null;
}

interface TopProduct {
  name: string;
  sku: string;
  qty: number;
  revenue: number;
}

interface PendingExpense {
  id: string;
  description: string;
  amount: number;
  due_date: string | null;
}

export default function DashboardPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);

  const [monthRevenue, setMonthRevenue] = useState(0);
  const [monthSalesCount, setMonthSalesCount] = useState(0);
  const [todayRevenue, setTodayRevenue] = useState(0);
  const [monthProfit, setMonthProfit] = useState(0);
  const [stockRetailValue, setStockRetailValue] = useState(0);
  const [totalPieces, setTotalPieces] = useState(0);

  const [last7Days, setLast7Days] = useState<{ label: string; total: number }[]>([]);
  const [paymentBreakdown, setPaymentBreakdown] = useState<
    { method: string; total: number; pct: number }[]
  >([]);
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);
  const [lowStock, setLowStock] = useState<LowStockItem[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [pendingExpenses, setPendingExpenses] = useState<PendingExpense[]>([]);

  useEffect(() => {
    async function loadDashboard() {
      setLoading(true);

      const now = new Date();
      const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      const startOfToday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      ).toISOString();

      // 1. Vendas do mês
      const { data: salesData } = await supabase
        .from('sales')
        .select('id, total_amount, payment_method, created_at')
        .gte('created_at', startOfMonth)
        .order('created_at', { ascending: false });

      const sales = (salesData as Sale[]) || [];
      const totalRev = sales.reduce((acc, s) => acc + Number(s.total_amount || 0), 0);
      const todayRev = sales
        .filter((s) => s.created_at >= startOfToday)
        .reduce((acc, s) => acc + Number(s.total_amount || 0), 0);

      setMonthRevenue(totalRev);
      setMonthSalesCount(sales.length);
      setTodayRevenue(todayRev);
      setRecentSales(sales.slice(0, 5));

      // Distribuição por forma de pagamento
      const methodMap: Record<string, number> = {};
      sales.forEach((s) => {
        const key = s.payment_method || 'Outros';
        methodMap[key] = (methodMap[key] || 0) + Number(s.total_amount || 0);
      });
      const breakdown = Object.entries(methodMap)
        .map(([method, total]) => ({
          method,
          total,
          pct: totalRev > 0 ? Math.round((total / totalRev) * 100) : 0,
        }))
        .sort((a, b) => b.total - a.total);
      setPaymentBreakdown(breakdown);

      // Gráfico últimos 7 dias
      const days: { label: string; total: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        const dayStr = d.toLocaleDateString('en-CA'); // YYYY-MM-DD no fuso local
        const label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
        const dayTotal = sales
          .filter((s) => new Date(s.created_at).toLocaleDateString('en-CA') === dayStr)
          .reduce((acc, s) => acc + Number(s.total_amount || 0), 0);
        days.push({ label, total: dayTotal });
      }
      setLast7Days(days);

      // 2. Financeiro do mês (Resultado líquido e contas a pagar)
      const { data: finData } = await supabase
        .from('financial_transactions')
        .select('id, description, type, amount, status, due_date, created_at')
        .order('due_date', { ascending: true });

      const transactions = finData || [];

      const isInMonth = (t: { due_date?: string | null; created_at?: string | null }) => {
        const refDate = t.due_date || t.created_at || '';
        return refDate.slice(0, 7) === currentYearMonth;
      };

      const isIncome = (type?: string | null) => type === 'in' || type === 'income';
      const isExpense = (type?: string | null) => type === 'out' || type === 'expense';

      const paidIn = transactions
        .filter((t) => isIncome(t.type) && t.status === 'paid' && isInMonth(t))
        .reduce((acc, t) => acc + Number(t.amount || 0), 0);

      const paidOut = transactions
        .filter((t) => isExpense(t.type) && t.status === 'paid' && isInMonth(t))
        .reduce((acc, t) => acc + Number(t.amount || 0), 0);

      setMonthProfit(paidIn - paidOut);

      const pending = transactions
        .filter((t) => isExpense(t.type) && t.status === 'pending')
        .slice(0, 4) as PendingExpense[];
      setPendingExpenses(pending);

      // 3. Estoque & Alerta de reposição
      const { data: variantsData } = await supabase
        .from('product_variants')
        .select('id, size, color, stock_quantity, products(name, sku, sale_price)');

      const variants = (variantsData as unknown as Array<{
        id: string;
        size: string;
        color: string;
        stock_quantity: number;
        products: { name: string; sku: string; sale_price: number } | null;
      }>) || [];

      let pieces = 0;
      let retailVal = 0;
      const low: LowStockItem[] = [];

      variants.forEach((v) => {
        const qty = Number(v.stock_quantity || 0);
        const price = Number(v.products?.sale_price || 0);
        pieces += qty;
        retailVal += qty * price;
        if (qty <= 3) {
          low.push({
            id: v.id,
            size: v.size,
            color: v.color,
            stock_quantity: qty,
            products: v.products
              ? { name: v.products.name, sku: v.products.sku }
              : null,
          });
        }
      });

      setTotalPieces(pieces);
      setStockRetailValue(retailVal);
      setLowStock(low.sort((a, b) => a.stock_quantity - b.stock_quantity).slice(0, 5));

      // 4. Top peças mais vendidas
      const { data: itemsData } = await supabase
        .from('sale_items')
        .select('quantity, unit_price, product_variants(products(name, sku))');

      const productAgg: Record<string, TopProduct> = {};
      (itemsData || []).forEach((item: Record<string, unknown>) => {
        const pv = item.product_variants as {
          products?: { name?: string; sku?: string };
        } | null;
        const name = pv?.products?.name || 'Peça';
        const sku = pv?.products?.sku || '-';
        const key = `${sku}-${name}`;
        const qty = Number(item.quantity || 0);
        const rev = qty * Number(item.unit_price || 0);

        if (!productAgg[key]) {
          productAgg[key] = { name, sku, qty: 0, revenue: 0 };
        }
        productAgg[key].qty += qty;
        productAgg[key].revenue += rev;
      });

      setTopProducts(
        Object.values(productAgg)
          .sort((a, b) => b.qty - a.qty)
          .slice(0, 5)
      );

      setLoading(false);
    }

    loadDashboard();
  }, [supabase]);

  const formatBRL = (val: number) =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const ticketMedio = monthSalesCount > 0 ? monthRevenue / monthSalesCount : 0;
  const maxDayTotal = Math.max(...last7Days.map((d) => d.total), 1);

  if (loading) {
    return (
      <div className="p-8 text-sm text-stone-500">
        Carregando indicadores da Belunna...
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Cabeçalho com atalhos rápidos */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Visão Geral — Belunna</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Resumo financeiro, desempenho de vendas e saúde do estoque em tempo real
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/estoque"
            className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 transition flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Peça
          </Link>
          <Link
            href="/pdv"
            className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 transition flex items-center gap-1.5 shadow-sm"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Abrir PDV
          </Link>
        </div>
      </div>

      {/* 4 KPIs Principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium">Faturamento do Mês</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-stone-900">{formatBRL(monthRevenue)}</p>
          <p className="text-[11px] text-stone-500">
            Hoje: <span className="font-semibold text-stone-800">{formatBRL(todayRevenue)}</span> •{' '}
            {monthSalesCount} venda(s)
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium">Ticket Médio</span>
            <ShoppingBag className="w-4 h-4 text-stone-700" />
          </div>
          <p className="text-2xl font-bold text-stone-900">{formatBRL(ticketMedio)}</p>
          <p className="text-[11px] text-stone-500">Valor médio gasto por cliente no mês</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium">Resultado Líquido (Mês)</span>
            <Wallet className="w-4 h-4 text-amber-600" />
          </div>
          <p
            className={`text-2xl font-bold ${
              monthProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {formatBRL(monthProfit)}
          </p>
          <p className="text-[11px] text-stone-500">Entradas pagas menos saídas pagas</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium">Potencial em Estoque</span>
            <Package className="w-4 h-4 text-stone-700" />
          </div>
          <p className="text-2xl font-bold text-stone-900">{formatBRL(stockRetailValue)}</p>
          <p className="text-[11px] text-stone-500">
            <span className="font-semibold text-stone-800">{totalPieces} peças</span> disponíveis na grade
          </p>
        </div>
      </div>

      {/* Gráfico de 7 Dias + Formas de Pagamento */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-stone-200 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-stone-900">Vendas dos Últimos 7 Dias</h2>
              <p className="text-xs text-stone-400">Evolução diária de faturamento no PDV</p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-3 items-end h-44 pt-4">
            {last7Days.map((day) => {
              const heightPct = Math.max(Math.round((day.total / maxDayTotal) * 100), 6);
              return (
                <div key={day.label} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[10px] font-medium text-stone-600">
                    {day.total > 0 ? `R$${Math.round(day.total)}` : '-'}
                  </span>
                  <div className="w-full max-w-[38px] bg-stone-100 rounded-t-lg h-28 flex items-end overflow-hidden">
                    <div
                      style={{ height: `${day.total > 0 ? heightPct : 4}%` }}
                      className={`w-full rounded-t-lg transition-all ${
                        day.total > 0 ? 'bg-stone-900' : 'bg-stone-200'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] text-stone-500">{day.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-stone-900">Meios de Pagamento</h2>
              <p className="text-xs text-stone-400">Participação no mês atual</p>
            </div>
            <CreditCard className="w-4 h-4 text-stone-400" />
          </div>

          {paymentBreakdown.length === 0 ? (
            <p className="text-xs text-stone-400 py-8 text-center">
              Nenhuma venda registrada neste mês ainda.
            </p>
          ) : (
            <div className="space-y-3.5 pt-1">
              {paymentBreakdown.map((item) => (
                <div key={item.method} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-stone-800">{item.method}</span>
                    <span className="text-stone-500">
                      {formatBRL(item.total)} ({item.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${item.pct}%` }}
                      className="h-full bg-stone-900 rounded-full"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top Peças + Alerta de Estoque Baixo + Últimas Vendas & Contas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top 5 Peças */}
        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-600" />
              Peças Mais Vendidas
            </h2>
          </div>

          {topProducts.length === 0 ? (
            <p className="text-xs text-stone-400 py-6 text-center">
              Realize vendas no PDV para ver o ranking.
            </p>
          ) : (
            <div className="divide-y divide-stone-100">
              {topProducts.map((prod, idx) => (
                <div key={prod.sku + idx} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-stone-900">{prod.name}</p>
                    <p className="text-[11px] text-stone-400">{prod.sku}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold text-stone-900">{prod.qty} un.</p>
                    <p className="text-[11px] text-emerald-700">{formatBRL(prod.revenue)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Alerta de Estoque Baixo */}
        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Alerta de Reposição (≤ 3 un.)
            </h2>
            <Link href="/estoque" className="text-[11px] text-stone-500 hover:text-stone-900">
              Ver tudo
            </Link>
          </div>

          {lowStock.length === 0 ? (
            <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl p-3 text-center">
              Nenhuma variação com estoque crítico no momento.
            </p>
          ) : (
            <div className="divide-y divide-stone-100">
              {lowStock.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-stone-900">
                      {item.products?.name || 'Peça'}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Tam: <strong className="text-stone-700">{item.size}</strong> • Cor:{' '}
                      <strong className="text-stone-700">{item.color}</strong>
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      item.stock_quantity === 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {item.stock_quantity === 0 ? 'Esgotado' : `${item.stock_quantity} un.`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Últimas Vendas & Contas Pendentes */}
        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
                <ArrowUpRight className="w-4 h-4 text-emerald-600" />
                Últimas Vendas
              </h2>
              <Link href="/financeiro" className="text-[11px] text-stone-500 hover:text-stone-900">
                Extrato
              </Link>
            </div>

            {recentSales.length === 0 ? (
              <p className="text-xs text-stone-400">Nenhuma venda registrada.</p>
            ) : (
              <div className="space-y-2">
                {recentSales.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between text-xs bg-stone-50 px-3 py-2 rounded-xl"
                  >
                    <span className="text-stone-600">
                      {s.payment_method} •{' '}
                      {new Date(s.created_at).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="font-semibold text-stone-900">
                      {formatBRL(Number(s.total_amount))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-stone-100 pt-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-rose-500" />
              Contas a Pagar Pendentes
            </h3>
            {pendingExpenses.length === 0 ? (
              <p className="text-[11px] text-stone-400">Nenhuma conta pendente.</p>
            ) : (
              <div className="space-y-1.5">
                {pendingExpenses.map((exp) => (
                  <div key={exp.id} className="flex items-center justify-between text-xs">
                    <span className="text-stone-600 truncate max-w-[165px]">
                      {exp.description}
                    </span>
                    <span className="font-medium text-rose-600">
                      {formatBRL(Number(exp.amount))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
