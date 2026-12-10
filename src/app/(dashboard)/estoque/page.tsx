'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  X,
  Layers,
  Save,
} from 'lucide-react';

interface VariantItem {
  id?: string;
  size: string;
  color: string;
  stock: number;
}

interface ProductRecord {
  id: string;
  name: string;
  sku: string;
  category: string;
  cost_price: number;
  sale_price: number;
  product_variants: {
    id: string;
    size: string;
    color: string;
    stock: number;
  }[];
}

const SIZES = ['PP', 'P', 'M', 'G', 'GG', 'Único'];
const CATEGORIES = [
  'Vestidos',
  'Blusas & Camisas',
  'Calças & Shorts',
  'Saias',
  'Conjuntos',
  'Moda Praia',
  'Acessórios',
  'Perfumaria',
];

export default function EstoquePage() {
  const supabase = createClient();

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [costPrice, setCostPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [variants, setVariants] = useState<VariantItem[]>([
    { size: 'P', color: 'Preto', stock: 5 },
  ]);

  const [newSize, setNewSize] = useState('M');
  const [newColor, setNewColor] = useState('');
  const [newStock, setNewStock] = useState('1');
  const [saving, setSaving] = useState(false);

  const formatBRL = (val: number) =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const costNum = parseFloat(costPrice) || 0;
  const saleNum = parseFloat(salePrice) || 0;
  const marginPct =
    saleNum > 0 ? (((saleNum - costNum) / saleNum) * 100).toFixed(1) : '0.0';

  async function loadProducts() {
    setLoading(true);
    const { data } = await supabase
      .from('products')
      .select('*, product_variants(id, size, color, stock)')
      .order('created_at', { ascending: false });

    setProducts(data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadProducts();
  }, []);

  function openCreateModal() {
    setEditingId(null);
    setName('');
    setSku(`BLN-${Math.floor(1000 + Math.random() * 9000)}`);
    setCategory(CATEGORIES[0]);
    setCostPrice('');
    setSalePrice('');
    setVariants([{ size: 'M', color: 'Preto', stock: 3 }]);
    setModalOpen(true);
  }

  function openEditModal(prod: ProductRecord) {
    setEditingId(prod.id);
    setName(prod.name);
    setSku(prod.sku);
    setCategory(prod.category);
    setCostPrice(String(prod.cost_price));
    setSalePrice(String(prod.sale_price));
    setVariants(
      (prod.product_variants ?? []).map((v) => ({
        id: v.id,
        size: v.size,
        color: v.color,
        stock: v.stock,
      }))
    );
    setModalOpen(true);
  }

  function handleAddVariantRow() {
    const cleanColor = newColor.trim();
    const qty = Math.max(0, parseInt(newStock, 10) || 0);
    if (!cleanColor) return;

    setVariants((prev) => {
      const idx = prev.findIndex(
        (v) =>
          v.size.toLowerCase() === newSize.toLowerCase() &&
          v.color.toLowerCase() === cleanColor.toLowerCase()
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], stock: copy[idx].stock + qty };
        return copy;
      }
      return [...prev, { size: newSize, color: cleanColor, stock: qty }];
    });

    setNewColor('');
    setNewStock('1');
  }

  function handleRemoveVariantRow(index: number) {
    setVariants((prev) => prev.filter((_, i) => i !== index));
  }

  function handleVariantStockChange(index: number, nextVal: number) {
    setVariants((prev) =>
      prev.map((v, i) => (i === index ? { ...v, stock: Math.max(0, nextVal) } : v))
    );
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !sku.trim()) return;
    if (variants.length === 0) {
      alert('Adicione ao menos uma variação (Tamanho e Cor) na grade.');
      return;
    }

    setSaving(true);
    let productId = editingId;

    if (!editingId) {
      const { data: created, error } = await supabase
        .from('products')
        .insert({
          name: name.trim(),
          sku: sku.trim().toUpperCase(),
          category,
          cost_price: costNum,
          sale_price: saleNum,
        })
        .select()
        .single();

      if (error || !created) {
        setSaving(false);
        alert('Erro ao cadastrar peça: ' + (error?.message ?? ''));
        return;
      }
      productId = created.id;
    } else {
      const { error } = await supabase
        .from('products')
        .update({
          name: name.trim(),
          sku: sku.trim().toUpperCase(),
          category,
          cost_price: costNum,
          sale_price: saleNum,
        })
        .eq('id', editingId);

      if (error) {
        setSaving(false);
        alert('Erro ao atualizar peça: ' + error.message);
        return;
      }

      const keptIds = variants.map((v) => v.id).filter(Boolean) as string[];
      if (keptIds.length > 0) {
        await supabase
          .from('product_variants')
          .delete()
          .eq('product_id', editingId)
          .not('id', 'in', `(${keptIds.join(',')})`);
      } else {
        await supabase.from('product_variants').delete().eq('product_id', editingId);
      }
    }

    for (const v of variants) {
      if (v.id) {
        await supabase
          .from('product_variants')
          .update({ size: v.size, color: v.color, stock: v.stock })
          .eq('id', v.id);
      } else {
        await supabase.from('product_variants').insert({
          product_id: productId,
          size: v.size,
          color: v.color,
          stock: v.stock,
        });
      }
    }

    setSaving(false);
    setModalOpen(false);
    loadProducts();
  }

  async function handleDeleteProduct(id: string) {
    if (!confirm('Deseja realmente excluir esta peça e sua grade?')) return;
    await supabase.from('products').delete().eq('id', id);
    loadProducts();
  }

  const filtered = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase()) ||
      p.category.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Estoque &amp; Grade</h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Controle de peças, margem automática e variações por tamanho e cor
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="px-4 py-2.5 bg-stone-900 text-white text-sm font-medium rounded-xl hover:bg-stone-800 transition flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>Nova Peça</span>
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, SKU ou categoria..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-stone-200 rounded-xl text-sm focus:outline-none focus:border-stone-900"
        />
      </div>

      {loading ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-sm text-stone-400">
          Carregando estoque da Belunna...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-sm text-stone-400">
          Nenhuma peça encontrada. Clique em <strong>Nova Peça</strong> para cadastrar.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((prod) => {
            const totalStock = (prod.product_variants ?? []).reduce(
              (acc, v) => acc + Number(v.stock || 0),
              0
            );
            const margin =
              Number(prod.sale_price) > 0
                ? (
                    ((Number(prod.sale_price) - Number(prod.cost_price)) /
                      Number(prod.sale_price)) *
                    100
                  ).toFixed(1)
                : '0.0';

            return (
              <div
                key={prod.id}
                className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-stone-400">
                        <span className="font-mono">{prod.sku}</span>
                        <span>•</span>
                        <span>{prod.category}</span>
                      </div>
                      <h3 className="text-base font-semibold text-stone-900 mt-0.5">
                        {prod.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditModal(prod)}
                        className="p-2 rounded-xl text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                        title="Editar"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteProduct(prod.id)}
                        className="p-2 rounded-xl text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Excluir"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-stone-50 p-3 rounded-xl text-xs">
                    <div>
                      <span className="text-stone-400 block">Custo</span>
                      <span className="font-medium text-stone-700">
                        {formatBRL(Number(prod.cost_price))}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-400 block">Venda</span>
                      <span className="font-semibold text-stone-900">
                        {formatBRL(Number(prod.sale_price))}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-400 block">Margem</span>
                      <span className="font-semibold text-emerald-700">
                        {margin}%
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs text-stone-500 mb-2">
                      <span className="flex items-center gap-1 font-medium">
                        <Layers className="w-3.5 h-3.5" /> Grade ({totalStock} un. total)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(prod.product_variants ?? []).map((v) => (
                        <span
                          key={v.id}
                          className={`px-2.5 py-1 rounded-lg text-xs border ${
                            v.stock < 3
                              ? 'bg-amber-50 border-amber-200 text-amber-900 font-medium'
                              : 'bg-stone-50 border-stone-200 text-stone-700'
                          }`}
                        >
                          {v.size} • {v.color}: <strong>{v.stock}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h2 className="text-lg font-bold text-stone-900">
                {editingId ? 'Editar Peça & Grade' : 'Cadastrar Nova Peça'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 text-stone-400 hover:text-stone-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Nome da Peça
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Vestido Midi Linho"
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-stone-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    SKU
                  </label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-xl focus:outline-none focus:border-stone-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Categoria
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Preço de Custo (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    placeholder="0,00"
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Preço de Venda (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    placeholder="0,00"
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                  />
                </div>

                <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-center">
                  <span className="text-[11px] text-emerald-700 block">
                    Margem Líquida
                  </span>
                  <span className="text-sm font-bold text-emerald-800">
                    {marginPct}%
                  </span>
                </div>
              </div>

              <div className="bg-stone-50 border border-stone-200 rounded-2xl p-4 space-y-3">
                <p className="text-xs font-semibold text-stone-800">
                  Grade de Variações (Tamanho + Cor + Saldo)
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={newSize}
                    onChange={(e) => setNewSize(e.target.value)}
                    className="px-3 py-2 text-xs border border-stone-300 rounded-xl bg-white"
                  >
                    {SIZES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={newColor}
                    onChange={(e) => setNewColor(e.target.value)}
                    placeholder="Cor (ex: Off-White, Preto)"
                    className="flex-1 min-w-[140px] px-3 py-2 text-xs border border-stone-300 rounded-xl bg-white"
                  />

                  <input
                    type="number"
                    min="0"
                    value={newStock}
                    onChange={(e) => setNewStock(e.target.value)}
                    placeholder="Qtd"
                    className="w-20 px-3 py-2 text-xs border border-stone-300 rounded-xl bg-white"
                  />

                  <button
                    type="button"
                    onClick={handleAddVariantRow}
                    className="px-3.5 py-2 bg-stone-900 text-white text-xs font-medium rounded-xl hover:bg-stone-800"
                  >
                    + Adicionar
                  </button>
                </div>

                <div className="space-y-1.5 max-h-44 overflow-y-auto pt-1">
                  {variants.map((v, idx) => (
                    <div
                      key={`${v.size}-${v.color}-${idx}`}
                      className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-stone-200 text-xs"
                    >
                      <span className="font-medium text-stone-800">
                        Tam: <strong>{v.size}</strong> • Cor: <strong>{v.color}</strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-stone-400">Saldo:</span>
                        <input
                          type="number"
                          min="0"
                          value={v.stock}
                          onChange={(e) =>
                            handleVariantStockChange(
                              idx,
                              parseInt(e.target.value, 10) || 0
                            )
                          }
                          className="w-16 px-2 py-1 text-center border border-stone-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveVariantRow(idx)}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-stone-900 text-white text-xs font-medium rounded-xl hover:bg-stone-800 disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Salvando...' : 'Salvar Peça'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
