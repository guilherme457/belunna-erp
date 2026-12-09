'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  LayoutDashboard,
  Shirt,
  ShoppingBag,
  Wallet,
  Tag,
  LogOut,
  Sparkles,
  Menu,
  X,
} from 'lucide-react';

const navItems = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/pdv', label: 'Frente de Caixa (PDV)', icon: ShoppingBag },
  { href: '/estoque', label: 'Estoque & Grade', icon: Shirt },
  { href: '/etiquetas', label: 'Etiquetas', icon: Tag },
  { href: '/financeiro', label: 'Financeiro', icon: Wallet },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const navContent = (
    <>
      <div className="overflow-y-auto">
        <div className="px-6 py-5 border-b border-stone-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-stone-900 text-amber-100 flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-[0.18em] uppercase text-stone-900 block leading-none">
                BELUNNA
              </span>
              <span className="text-[11px] text-stone-400 mt-1 block">
                Gestão &amp; PDV
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Fechar menu"
            className="lg:hidden p-2 rounded-xl text-stone-500 hover:bg-stone-100 hover:text-stone-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-stone-900 text-white shadow-sm'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-stone-100 shrink-0">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-stone-500 hover:bg-rose-50 hover:text-rose-700 transition"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sair do sistema</span>
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Barra superior exclusiva para mobile */}
      <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-stone-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-stone-900 text-amber-100 flex items-center justify-center shadow-sm">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <span className="text-base font-bold tracking-[0.16em] uppercase text-stone-900 block leading-none">
              BELUNNA
            </span>
            <span className="text-[10px] text-stone-400 mt-0.5 block">
              Gestão &amp; PDV
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Abrir menu"
          className="p-2 rounded-xl border border-stone-200 bg-stone-50 text-stone-800 hover:bg-stone-100 transition"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      {/* Gaveta mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] bg-white border-r border-stone-200 flex flex-col justify-between h-full shadow-xl">
            {navContent}
          </aside>
        </div>
      )}

      {/* Sidebar fixa para desktop */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-white border-r border-stone-200 flex-col justify-between min-h-screen">
        {navContent}
      </aside>
    </>
  );
}
