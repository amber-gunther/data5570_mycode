-- Additive: run in Supabase SQL Editor to add default recipes.
-- Safe to re-run.

insert into recipes (title, notes, servings)
select 'Peanut butter and jelly sandwich', 'Spread peanut butter and jelly on bread, then close the sandwich.', 1
where not exists (select 1 from recipes where title = 'Peanut butter and jelly sandwich');

insert into recipe_ingredients (recipe_id, name, quantity, unit)
select r.id, 'bread', 2.00, 'slices'
from recipes r
where r.title = 'Peanut butter and jelly sandwich'
  and not exists (
    select 1 from recipe_ingredients i
    where i.recipe_id = r.id and i.name = 'bread'
  );

insert into recipe_ingredients (recipe_id, name, quantity, unit)
select r.id, 'peanut butter', 2.00, 'Tbsp'
from recipes r
where r.title = 'Peanut butter and jelly sandwich'
  and not exists (
    select 1 from recipe_ingredients i
    where i.recipe_id = r.id and i.name = 'peanut butter'
  );

insert into recipe_ingredients (recipe_id, name, quantity, unit)
select r.id, 'jelly', 1.00, 'Tbsp'
from recipes r
where r.title = 'Peanut butter and jelly sandwich'
  and not exists (
    select 1 from recipe_ingredients i
    where i.recipe_id = r.id and i.name = 'jelly'
  );

insert into recipes (title, notes, servings)
select 'Oatmeal', 'Simmer oats in milk until thick.', 1
where not exists (select 1 from recipes where title = 'Oatmeal');

insert into recipe_ingredients (recipe_id, name, quantity, unit)
select r.id, 'oats', 0.50, 'cup'
from recipes r
where r.title = 'Oatmeal'
  and not exists (
    select 1 from recipe_ingredients i
    where i.recipe_id = r.id and i.name = 'oats'
  );

insert into recipe_ingredients (recipe_id, name, quantity, unit)
select r.id, 'milk', 1.00, 'cup'
from recipes r
where r.title = 'Oatmeal'
  and not exists (
    select 1 from recipe_ingredients i
    where i.recipe_id = r.id and i.name = 'milk'
  );
