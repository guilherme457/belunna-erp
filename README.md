# Belunna ERP & PDV (Next.js + Supabase)

## 1. Banco de Dados (Supabase)
1. Acesse seu projeto no Supabase e abra o **SQL Editor**.
2. Execute o conteúdo de `supabase/schema.sql`.
3. Em **Authentication -> Users**, crie um usuário de e-mail e senha para a equipe da loja.

## 2. Variáveis de Ambiente
Copie `.env.example` para `.env.local` e preencha:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## 3. Rodar o Projeto
```bash
npm install
npm run dev
```
