-- Run once in the Supabase SQL editor so recipes can store per-serving macros.

alter table recipes add column if not exists calories numeric(10, 1);
alter table recipes add column if not exists protein_g numeric(10, 1);
alter table recipes add column if not exists carbs_g numeric(10, 1);
alter table recipes add column if not exists fat_g numeric(10, 1);
