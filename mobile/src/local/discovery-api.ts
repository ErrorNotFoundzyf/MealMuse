import { randomCombination, storeCombination, combinationKinds } from './ingredient-combination.ts';
import type { SQLiteDatabase } from 'expo-sqlite';
import { loadCandidatePool, publicDish } from './recommendation-data.ts';
import { matchPantry } from './discovery.ts';

export function createDiscoveryApi(db: SQLiteDatabase) {
  return async (path: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body || '{}'));
    const ids = body.selected_recipe_ids ?? [];
    if (!Array.isArray(ids) || ids.length > 20 || ids.some(id => typeof id !== 'string')) throw new Error('所选菜品无效');
    if (path === '/recommendations/combination') {if(!combinationKinds.includes(body.combination_kind||''))throw new Error('请选择有效的菜品类型');return storeCombination(db,body.ingredient_ids,body.combination_kind||'');}
    if (path === '/recommendations/discover') {
      const category=body.category_id||'';
      if(!combinationKinds.includes(category))throw new Error('请选择有效的菜品类型');
      return randomCombination(db, ids, body.previous_id,category);
    }
    const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    const pool = (await loadCandidatePool(db, { today: date, allowNonseasonal: !!body.allow_nonseasonal })).filter(d => !ids.includes(d.recipe_id));
    const ingredients = body.ingredient_ids;
    if (!Array.isArray(ingredients) || !ingredients.length || ingredients.length > 100 || ingredients.some(id => typeof id !== 'string')) throw new Error('请先选择家里有的食材（最多100种）');
    // Recipe roles determine requirements: even a seasoning-category ingredient
    // must be present when the recipe explicitly lists it as a main ingredient.
    const dishes = pool.map(publicDish);
    const matched = matchPantry(dishes, ingredients);
    const originals = new Map(pool.map(d => [d.recipe_id, publicDish(d)]));
    return { ready: matched.ready.map(m => ({...m,dish:originals.get(m.dish.recipe_id)!})), missingOne: matched.missingOne.map(m => ({...m,dish:originals.get(m.dish.recipe_id)!})) };
  };
}
