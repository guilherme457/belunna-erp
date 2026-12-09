'use client';

import { useEffect, useState } from 'react';
import BarcodeSvg from '@/components/BarcodeSvg';
import { createClient } from '@/lib/supabase/client';
import {
  Printer,
  Search,
  Tag,
  Plus,
  Minus,
  Trash2,
  SlidersHorizontal,
  Layers,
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
  sale_price: number;
  product_variants: Variant[];
}

interface LabelItem {
  variantId: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  price: number;
  qty: number;
}

interface PresetConfig {
  id: string;
  label: string;
  pageType: 'A4' | 'thermal';
  labelWidthMm: number;
  labelHeightMm: number;
  columns: number;
  gapXMm: number;
  gapYMm: number;
  marginTopMm: number;
  marginLeftMm: number;
}

const PRESETS: PresetConfig[] = [
  {
    id: 'a4-3x10',
    label: 'Folha A4 • 30 etiquetas (66,7 × 25,4 mm)',
    pageType: 'A4',
    labelWidthMm: 66.7,
    labelHeightMm: 25.4,
    columns: 3,
    gapXMm: 2.5,
    gapYMm: 0,
    marginTopMm: 12.7,
    marginLeftMm: 4.5,
  },
  {
    id: 'a4-2x7',
    label: 'Folha A4 • 14 etiquetas (99 × 38,1 mm)',
    pageType: 'A4',
    labelWidthMm: 99,
    labelHeightMm: 38.1,
    columns: 2,
    gapXMm: 3,
    gapYMm: 0,
    marginTopMm: 15,
    marginLeftMm: 4.5,
  },
  {
    id: 'thermal-50x30',
    label: 'Térmica / Tag • 1 coluna (50 × 30 mm)',
    pageType: 'thermal',
    labelWidthMm: 50,
    labelHeightMm: 30,
    columns: 1,
    gapXMm: 0,
    gapYMm: 2,
    marginTopMm: 1,
    marginLeftMm: 1,
  },
  {
    id: 'thermal-40x25',
    label: 'Térmica / Tag • 1 coluna (40 × 25 mm)',
    pageType: 'thermal',
    labelWidthMm: 40,
    labelHeightMm: 25,
    columns: 1,
    gapXMm: 0,
    gapYMm: 2,
    marginTopMm: 1,
    marginLeftMm: 1,
  },
];

export default function EtiquetasPage() {
  const supabase = createClient();

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [queue, setQueue] = useState<LabelItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPreset, setSelectedPreset] = useState<string>('a4-3x10');
  const [labelWidthMm, setLabelWidthMm] = useState<number>(66.7);
  const [labelHeightMm, setLabelHeightMm] = useState<number>(25.4);
  const [columns, setColumns] = useState<number>(3);
  const [gapXMm, setGapXMm] = useState<number>(2.5);
  const [gapYMm, setGapYMm] = useState<number>(0);
  const [marginTopMm, setMarginTopMm] = useState<number>(12.7);
  const [marginLeftMm, setMarginLeftMm] = useState<number>(4.5);

  const [showBrand, setShowBrand] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showVariant, setShowVariant] = useState(true);

  useEffect(() => {
    async function loadProducts() {
      setLoading(true);
      const { data } = await supabase
        .from('products')
        .select('id, name, sku, category, sale_price, product_variants(id, size, color, stock)')
        .order('name');

      if (data) setProducts(data as Product[]);
      setLoading(false);
    }
    loadProducts();
  }, [supabase]);

  function applyPreset(presetId: string) {
    setSelectedPreset(presetId);
    const found = PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setLabelWidthMm(found.labelWidthMm);
    setLabelHeightMm(found.labelHeightMm);
    setColumns(found.columns);
    setGapXMm(found.gapXMm);
    setGapYMm(found.gapYMm);
    setMarginTopMm(found.marginTopMm);
    setMarginLeftMm(found.marginLeftMm);
  }

  function addVariantToQueue(product: Product, variant: Variant, qtyToAdd = 1) {
    setQueue((prev) => {
      const existing = prev.find((i) => i.variantId === variant.id);
      if (existing) {
        return prev.map((i) =>
          i.variantId === variant.id ? { ...i, qty: i.qty + qtyToAdd } : i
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
          qty: qtyToAdd,
        },
      ];
    });
  }

  function addAllStockToQueue() {
    const items: LabelItem[] = [];
    products.forEach((p) => {
      p.product_variants.forEach((v) => {
        if (v.stock > 0) {
          items.push({
            variantId: v.id,
            productName: p.name,
            sku: p.sku,
            size: v.size,
            color: v.color,
            price: Number(p.sale_price),
            qty: v.stock,
          });
        }
      });
    });
    setQueue(items);
  }

  function updateQueueQty(variantId: string, delta: number) {
    setQueue((prev) =>
      prev
        .map((item) =>
          item.variantId === variantId ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  }

  function setQueueQtyDirect(variantId: string, newQty: number) {
    if (newQty <= 0) {
      setQueue((prev) => prev.filter((item) => item.variantId !== variantId));
      return;
    }
    setQueue((prev) =>
      prev.map((item) =>
        item.variantId === variantId ? { ...item, qty: Math.min(999, newQty) } : item
      )
    );
  }

  const expandedLabels = queue.flatMap((item) =>
    Array.from({ length: item.qty }, (_, idx) => ({
      ...item,
      uniqueKey: `${item.variantId}-${idx}`,
    }))
  );

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase())
  );

  const formatBRL = (val: number) =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const isCompact = labelHeightMm <= 27 || labelWidthMm <= 45;

  return (
    <>
      <style jsx global>{`
        .barcode-wrapper svg {
          max-width: 100% !important;
          height: auto !important;
        }

        @media print {
          @page {
            margin: 0;
          }
          body {
            background: white !important;
          }
          body * {
            visibility: hidden;
          }
          #belunna-print-sheet,
          #belunna-print-sheet * {
            visibility: visible;
          }
          #belunna-print-sheet {
            position: absolute;
            left: 0;
            top: 0;
            width: auto !important;
            background: white !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            padding-top: ${marginTopMm}mm !important;
            padding-left: ${marginLeftMm}mm !important;
            padding-right: 0 !important;
            padding-bottom: 0 !important;
            margin: 0 !important;
          }
          .label-cell {
            border: none !important;
            border-radius: 0 !important;
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      <div className="space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">Etiquetas &amp; Código de Barras</h1>
            <p className="text-xs text-stone-500 mt-0.5">
              Ajuste as medidas da folha ou bobina e imprima etiquetas com SKU, nome, grade e preço
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={addAllStockToQueue}
              className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 transition flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              Puxar Todo Estoque
            </button>
            <button
              type="button"
              disabled={expandedLabels.length === 0}
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 transition disabled:opacity-40 flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-4 h-4" />
              Imprimir ({expandedLabels.length})
            </button>
          </div>
        </div>

        {/* Painel de Medidas da Folha / Etiqueta */}
        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
              <SlidersHorizontal className="w-4 h-4 text-stone-600" />
              <span>Configuração da Folha e Medidas (mm)</span>
            </div>

            <select
              value={selectedPreset}
              onChange={(e) => applyPreset(e.target.value)}
              className="text-xs border border-stone-300 rounded-xl px-3 py-2 bg-stone-50 font-medium text-stone-800"
            >
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
              <option value="custom">Personalizado (Manual)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
            <div>
              <label className="block text-stone-500 mb-1">Largura Etq. (mm)</label>
              <input
                type="number"
                step="0.1"
                value={labelWidthMm}
                onChange={(e) => {
                  setSelectedPreset('custom');
                  setLabelWidthMm(Number(e.target.value) || 10);
                }}
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-stone-500 mb-1">Altura Etq. (mm)</label>
              <input
                type="number"
                step="0.1"
                value={labelHeightMm}
                onChange={(e) => {
                  setSelectedPreset('custom');
                  setLabelHeightMm(Number(e.target.value) || 10);
                }}
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-stone-500 mb-1">Colunas</label>
              <input
                type="number"
                min="1"
                max="6"
                value={columns}
                onChange={(e) => {
                  setSelectedPreset('custom');
                  setColumns(Math.max(1, Number(e.target.value) || 1));
                }}
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-stone-500 mb-1">Espaço Horiz. (mm)</label>
              <input
                type="number"
                step="0.1"
                value={gapXMm}
                onChange={(e) => {
                  setSelectedPreset('custom');
                  setGapXMm(Number(e.target.value) || 0);
                }}
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-stone-500 mb-1">Espaço Vert. (mm)</label>
              <input
                type="number"
                step="0.1"
                value={gapYMm}
                onChange={(e) => {
                  setSelectedPreset('custom');
                  setGapYMm(Number(e.target.value) || 0);
                }}
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-stone-500 mb-1">Margem Topo (mm)</label>
              <input
                type="number"
                step="0.1"
                value={marginTopMm}
                onChange={(e) => {
                  setSelectedPreset('custom');
                  setMarginTopMm(Number(e.target.value) || 0);
                }}
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-stone-500 mb-1">Margem Esq. (mm)</label>
              <input
                type="number"
                step="0.1"
                value={marginLeftMm}
                onChange={(e) => {
                  setSelectedPreset('custom');
                  setMarginLeftMm(Number(e.target.value) || 0);
                }}
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-stone-100 text-xs text-stone-700">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showBrand}
                onChange={(e) => setShowBrand(e.target.checked)}
                className="rounded border-stone-300"
              />
              Exibir marca <strong>BELUNNA</strong>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showVariant}
                onChange={(e) => setShowVariant(e.target.checked)}
                className="rounded border-stone-300"
              />
              Exibir tamanho e cor
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showPrice}
                onChange={(e) => setShowPrice(e.target.checked)}
                className="rounded border-stone-300"
              />
              Exibir valor (R$)
            </label>
          </div>
        </div>

        {/* Seleção de Peças + Fila de Impressão */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar peça por nome ou código SKU..."
                className="w-full pl-10 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:border-stone-900"
              />
            </div>

            {loading ? (
              <p className="text-xs text-stone-400 py-6 text-center">Carregando peças...</p>
            ) : (
              <div className="divide-y divide-stone-100 max-h-96 overflow-y-auto pr-1">
                {filteredProducts.map((product) => (
                  <div key={product.id} className="py-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold text-stone-900">{product.name}</p>
                        <p className="text-[11px] text-stone-400">
                          {product.sku} • {formatBRL(Number(product.sale_price))}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {product.product_variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => addVariantToQueue(product, v, 1)}
                          className="px-2.5 py-1 rounded-lg border border-stone-200 bg-stone-50 hover:border-stone-900 hover:bg-white text-[11px] text-stone-700 transition flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>
                            {v.size} • {v.color} ({v.stock})
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                <span className="text-sm font-semibold text-stone-900 flex items-center gap-2">
                  <Tag className="w-4 h-4" />
                  Fila de Etiquetas
                </span>
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="text-[11px] text-rose-600 hover:underline"
                  >
                    Limpar tudo
                  </button>
                )}
              </div>

              {queue.length === 0 ? (
                <p className="text-xs text-stone-400 py-12 text-center">
                  Clique nas variações ao lado para adicionar etiquetas à fila.
                </p>
              ) : (
                <div className="divide-y divide-stone-100 max-h-80 overflow-y-auto my-2">
                  {queue.map((item) => (
                    <div
                      key={item.variantId}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-stone-900 truncate">
                          {item.productName}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {item.sku} • {item.size}/{item.color}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateQueueQty(item.variantId, -1)}
                          className="p-1 rounded-lg bg-stone-100 hover:bg-stone-200"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min="1"
                          max="999"
                          value={item.qty}
                          onChange={(e) =>
                            setQueueQtyDirect(item.variantId, Number(e.target.value) || 0)
                          }
                          className="w-10 text-center text-xs font-semibold border border-stone-200 rounded-md py-0.5"
                        />
                        <button
                          type="button"
                          onClick={() => updateQueueQty(item.variantId, 1)}
                          className="p-1 rounded-lg bg-stone-100 hover:bg-stone-200"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQueueQty(item.variantId, -item.qty)}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg ml-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Pré-visualização da Folha */}
        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3 overflow-x-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <h2 className="text-sm font-semibold text-stone-900">
              Pré-visualização da Folha ({expandedLabels.length} etiqueta(s))
            </h2>
            <span className="text-[11px] text-stone-400">
              Na janela de impressão, deixe Margens em &quot;Nenhuma&quot; e Escala em &quot;100%&quot;
            </span>
          </div>

          {expandedLabels.length === 0 ? (
            <div className="border border-dashed border-stone-200 rounded-xl py-10 text-center text-xs text-stone-400">
              Nenhuma etiqueta na fila para visualizar.
            </div>
          ) : (
            <div
              id="belunna-print-sheet"
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${columns}, ${labelWidthMm}mm)`,
                columnGap: `${gapXMm}mm`,
                rowGap: `${gapYMm}mm`,
              }}
              className="w-fit bg-stone-50 p-3 rounded-xl border border-stone-200"
            >
              {expandedLabels.map((lbl) => (
                <div
                  key={lbl.uniqueKey}
                  style={{
                    width: `${labelWidthMm}mm`,
                    height: `${labelHeightMm}mm`,
                  }}
                  className="label-cell bg-white border border-dashed border-stone-300 rounded px-1.5 py-1 flex flex-col items-center justify-between text-center overflow-hidden"
                >
                  <div className="w-full leading-tight">
                    {showBrand && (
                      <p className="text-[7px] font-bold tracking-[0.18em] uppercase text-stone-500">
                        BELUNNA
                      </p>
                    )}
                    <p
                      className={`font-semibold text-stone-900 truncate ${
                        isCompact ? 'text-[8.5px]' : 'text-[10px]'
                      }`}
                    >
                      {lbl.productName}
                    </p>
                    {showVariant && (
                      <p className="text-[7.5px] text-stone-600 truncate">
                        Tam: {lbl.size} • {lbl.color}
                      </p>
                    )}
                  </div>

                  <div className="barcode-wrapper my-auto flex items-center justify-center w-full overflow-hidden">
                    <BarcodeSvg
                      value={lbl.sku?.trim() || 'BELUNNA'}
                      width={isCompact ? 1.05 : 1.35}
                      height={isCompact ? 18 : 26}
                      fontSize={isCompact ? 8 : 9}
                      displayValue={true}
                    />
                  </div>

                  {showPrice && (
                    <p
                      className={`font-bold text-stone-900 leading-none ${
                        isCompact ? 'text-[9.5px]' : 'text-[11px]'
                      }`}
                    >
                      {formatBRL(lbl.price)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
