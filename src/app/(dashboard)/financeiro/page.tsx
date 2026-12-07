'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  CheckCircle2,
  Clock,
  Wallet,
} from 'lucide-react';

interface TransactionRow {
  id: string;
  type: 'in' | 'out';
  description: string;
  category: string;
  amount: number;
  status: 'paid' | 'pending';
  due_date: string;
  created_at: string;
}

export default function FinanceiroPage() {
  const supabase = createClient();

  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [filterType, setFilterType] = useState<'all' | 'in' | 'out'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'paid' | 'pending'>('all');
  const [loading, setLoading] = useState(true);

  const [type, setType] = useState<'out' | 'in'>('out');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Fornecedores');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<'pending' | 'paid'>('pending');
  const [dueDate, setDueDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [submitting, setSubmitting] = useState(false);

  const formatBRL = (val: number) =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  async function loadTransactions() {
    setLoading(true);
    const { data } = await supabase
      .from('financial_transactions')
      .select('*')
      .order('due_date', { ascending: false })
      .order('created_at', { ascending: false });

    setTransactions((data as TransactionRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateTransaction(e: React.FormEvent) {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (!description.trim() || isNaN(numAmount) || numAmount <= 0) return;

    setSubmitting(true);
    const { error } = await supabase.from('financial_transactions').insert({
      type,
      description: description.trim(),
      category: category.trim() || 'Geral',
      amount: numAmount,
      status,
      due_date: dueDate,
    });

    setSubmitting(false);

    if (!error) {
      setDescription('');
      setAmount('');
      loadTransactions();
    }
  }

  async function handleMarkAsPaid(id: string) {
    const { error } = await supabase
      .from('financial_transactions')
      .update({ status: 'paid' })
      .eq('id', id);

    if (!error) {
      loadTransactions();
    }
  }

  const totalPaidIn = transactions
    .filter((t) => t.type === 'in' && t.status === 'paid')
    .reduce((acc, t) => acc + Number(t.amount), 0);

  const totalPaidOut = transactions
    .filter((t) => t.type === 'out' && t.status === 'paid')
    .reduce((acc, t) => acc + Number(t.amount), 0);

  const totalPendingOut = transactions
    .filter((t) => t.type === 'out' && t.status === 'pending')
    .reduce((acc, t) => acc + Number(t.amount), 0);

  const netCashBalance = totalPaidIn - totalPaidOut;

  const filtered = transactions.filter((t) => {
    if (filterType !== 'all' && t.type !== filterType) return false;
    if (filterStatus !== 'all' && t.status !== filterStatus) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">
          Financeiro &amp; Contas a Pagar
        </h1>
        <p className="text-xs text-stone-500 mt-0.5">
          Fluxo de caixa unificado com vendas do PDV e controle de obrigações
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Entradas Realizadas</span>
            <ArrowUpRight className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-bold text-emerald-700 mt-2">
            {formatBRL(totalPaidIn)}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Saídas Pagas</span>
            <ArrowDownRight className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-xl font-bold text-rose-700 mt-2">
            {formatBRL(totalPaidOut)}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>A Pagar (Pendente)</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-xl font-bold text-amber-700 mt-2">
            {formatBRL(totalPendingOut)}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Saldo Líquido Realizado</span>
            <Wallet className="w-4 h-4 text-stone-800" />
          </div>
          <p
            className={`text-xl font-bold mt-2 ${
              netCashBalance >= 0 ? 'text-stone-900' : 'text-rose-700'
            }`}
          >
            {formatBRL(netCashBalance)}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleCreateTransaction}
        className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm space-y-4"
      >
        <h2 className="text-sm font-semibold text-stone-900">
          Novo Lançamento / Conta a Pagar
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-stone-600 mb-1">
              Tipo
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as 'out' | 'in')}
              className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl bg-white"
            >
              <option value="out">Saída / Conta a Pagar</option>
              <option value="in">Entrada Manual</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-stone-600 mb-1">
              Descrição
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Aluguel Loja, Fornecedor Malhas, Luz"
              className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-stone-600 mb-1">
              Categoria
            </label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Fornecedores"
              className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-stone-600 mb-1">
              Valor (R$)
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0,00"
              className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-stone-600 mb-1">
              Vencimento / Data
            </label>
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-stone-600">Status inicial:</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'pending' | 'paid')}
              className="px-3 py-1.5 border border-stone-300 rounded-xl bg-stone-50"
            >
              <option value="pending">Pendente (A Pagar)</option>
              <option value="paid">Pago / Realizado</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-stone-900 text-white text-xs font-medium rounded-xl hover:bg-stone-800 transition disabled:opacity-50 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            {submitting ? 'Salvando...' : 'Adicionar Lançamento'}
          </button>
        </div>
      </form>

      <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-stone-900">
            Movimentações &amp; Contas
          </h2>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'all' | 'in' | 'out')}
              className="px-3 py-1.5 border border-stone-300 rounded-xl bg-white"
            >
              <option value="all">Todos os tipos</option>
              <option value="in">Somente Entradas</option>
              <option value="out">Somente Saídas</option>
            </select>

            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as 'all' | 'paid' | 'pending')
              }
              className="px-3 py-1.5 border border-stone-300 rounded-xl bg-white"
            >
              <option value="all">Todos os status</option>
              <option value="paid">Pagos</option>
              <option value="pending">Pendentes</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-stone-400 py-8 text-center">
            Carregando lançamentos...
          </p>
        ) : filtered.length === 0 ? (
          <p className="text-xs text-stone-400 py-8 text-center">
            Nenhum registro encontrado para os filtros selecionados.
          </p>
        ) : (
          <div className="divide-y divide-stone-100">
            {filtered.map((row) => {
              const isIn = row.type === 'in';
              const isPaid = row.status === 'paid';

              return (
                <div
                  key={row.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-xl ${
                        isIn
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {isIn ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <ArrowDownRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 truncate">
                        {row.description}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {row.category || 'Geral'} • Venc:{' '}
                        {row.due_date
                          ? new Date(`${row.due_date}T12:00:00`).toLocaleDateString('pt-BR')
                          : '-'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                        isPaid
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {isPaid ? 'Pago' : 'Pendente'}
                    </span>

                    <span
                      className={`font-bold ${
                        isIn ? 'text-emerald-700' : 'text-stone-900'
                      }`}
                    >
                      {isIn ? '+' : '-'} {formatBRL(Number(row.amount))}
                    </span>

                    {!isPaid && (
                      <button
                        type="button"
                        onClick={() => handleMarkAsPaid(row.id)}
                        className="px-2.5 py-1 rounded-lg border border-stone-300 text-[11px] font-medium text-stone-700 hover:bg-stone-50 flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Marcar Pago
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
