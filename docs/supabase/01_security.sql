-- =====================================================================
-- 01_security.sql – zamknięcie Data API Supabase dla tabel aplikacji
-- =====================================================================
-- Kiedy: PO pierwszej migracji (dotnet ef database update), osobno na
-- kluczyki-dev i kluczyki-prod. Gdzie: Supabase → SQL Editor → Run.
-- Skrypt można uruchamiać wielokrotnie (nic nie psuje przy powtórce).
--
-- Dlaczego:
--   Supabase udostępnia tabele ze schematu public przez REST/GraphQL
--   (Data API, /rest/v1/...). Klucz "anon" jest z założenia publiczny
--   (trafia do przeglądarek), więc tabela bez RLS i z uprawnieniami dla
--   ról anon/authenticated byłaby czytelna – i zapisywalna – dla każdego,
--   kto zna adres projektu. Nasza aplikacja Data API nie używa wcale.
--
--   1) RLS włączone BEZ żadnych polityk = przez Data API nie widać
--      żadnego wiersza (domyślnie "deny all").
--   2) REVOKE odbiera rolom API same uprawnienia do tabel – druga,
--      niezależna warstwa (gdyby ktoś kiedyś wyłączył RLS albo dodał
--      zbyt szeroką politykę).
--
-- Dlaczego backend dalej działa:
--   Backend (EF Core/Npgsql) łączy się przez session pooler jako użytkownik
--   postgres – ten sam, który wykonał migrację, więc jest WŁAŚCICIELEM
--   tabel. Właściciel tabeli omija RLS (nie używamy FORCE ROW LEVEL
--   SECURITY), a REVOKE dotyczy tylko ról anon i authenticated.
--
-- Uwaga na przyszłość: każda NOWA tabela dodana migracją też musi dostać
--   "enable row level security" (dopisz ją tutaj i uruchom skrypt ponownie).
-- =====================================================================

begin;

-- 1) RLS bez polityk
alter table public.cars                    enable row level security;
alter table public.car_logs                enable row level security;
alter table public.users                   enable row level security;
alter table public."__EFMigrationsHistory" enable row level security;

-- 2) Odebranie uprawnień rolom Data API
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- 3) Dodatkowo (poza minimum z planu): Supabase ma domyślne uprawnienia
--    (default privileges), które dają anon/authenticated dostęp do KAŻDEJ
--    nowej tabeli tworzonej przez postgres. Bez tego kolejna migracja
--    znowu otworzyłaby nowe tabele dla Data API.
alter default privileges for role postgres in schema public
    revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public
    revoke all on sequences from anon, authenticated;

commit;

-- ---------------------------------------------------------------------
-- Kontrola: wszystkie 4 tabele muszą mieć rls_wlaczone = true ...
select c.relname as tabela, c.relrowsecurity as rls_wlaczone
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1;

-- ... a to zapytanie ma zwrócić 0 wierszy (brak uprawnień dla ról API).
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
order by 1, 2, 3;
