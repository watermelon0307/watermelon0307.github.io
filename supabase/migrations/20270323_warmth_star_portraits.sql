-- Extend only the two existing constrained appearance fields. No URLs,
-- additional profile fields, membership changes or new execution grants.
-- Older clients render an unknown combination as the default glyph.
begin;
set local lock_timeout='3s';
set local statement_timeout='10s';
alter table warmth_stars.profiles
  drop constraint if exists profiles_symbol_check,
  drop constraint if exists profiles_cover_check,
  add constraint profiles_symbol_check check(symbol between 0 and 28811),
  add constraint profiles_cover_check check(cover between 0 and 1541);
commit;
