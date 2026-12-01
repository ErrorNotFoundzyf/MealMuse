import type { SQLiteDatabase } from 'expo-sqlite';
import type { MealDish, IngredientCategory } from '../types';
import { recentDayStart } from './candidates.ts';

type Food = {id:string;name:string;ingredient_category:IngredientCategory|null;is_hidden?:boolean|number;deleted_at?:string|null};
type DB = Pick<SQLiteDatabase,'getAllAsync'|'getFirstAsync'|'runAsync'>;
export const combinationKinds = ['', 'meat', 'vegetable', 'soup', 'staple', 'hearty', 'fruit', 'dessert'] as const;
export type CombinationKind = typeof combinationKinds[number];
const pairKey=(ids:string[])=>JSON.stringify([...ids].sort());
export const combinationId=(ids:string[],kind:CombinationKind='')=>`combo:${encodeURIComponent(pairKey(ids))}${['soup','staple','fruit','dessert','hearty'].includes(kind)?`:${kind}`:''}`;
const isMeat=(i:Food)=>i.ingredient_category==='meat'||i.ingredient_category==='seafood';

function matchesKind(foods:Food[],kind:CombinationKind):boolean {
  const meat=foods.some(isMeat);
  if(kind==='meat'||kind==='hearty')return meat;
  if(kind==='vegetable'||kind==='dessert')return !meat;
  if(kind==='fruit')return foods.every(i=>i.ingredient_category==='fruit');
  if(kind==='staple')return foods.some(i=>i.ingredient_category==='staple');
  return true;
}

export function buildCombination(foods:Food[],kind:CombinationKind=''):MealDish {
  if(foods.length!==2||foods[0]!.id===foods[1]!.id||foods.some(i=>i.ingredient_category==='seasoning'||i.is_hidden||i.deleted_at))throw new Error('请选择两个不同的非调料食材');
  if(!combinationKinds.includes(kind)||!matchesKind(foods,kind))throw new Error('所选食材不符合该菜品类型，请重新组合');
  const ordered=[...foods].sort((a,b)=>Number(isMeat(a))-Number(isMeat(b))||a.id.localeCompare(b.id));
  const category=['soup','staple','fruit','dessert'].includes(kind)?kind:ordered.some(isMeat)?'meat':'vegetable';
  const a=ordered[0]!.name,b=ordered[1]!.name;
  const name=kind==='soup'?`${a}${b}汤`:kind==='staple'?`${a}配${b}`:kind==='fruit'?`${a}${b}果盘`:kind==='dessert'?`${a}${b}甜点`:`${a}炒${b}`;
  const label=({meat:'荤菜',vegetable:'素菜',soup:'汤',staple:'主食',fruit:'水果',dessert:'甜点'} as Record<string,string>)[category]!;
  return {recipe_id:combinationId(ordered.map(i=>i.id),kind),name,category_id:category,category_name:kind==='hearty'?`${label} · 硬菜`:label,is_hearty:kind==='hearty',source:'rule_combination',combination_kind:kind,ingredients:ordered.map(i=>({ingredient_id:i.id,name:i.name,is_main:true,quantity:null,unit:null})),steps:null,notes:null,cook_time_minutes:null};
}

export function chooseCombination(foods:Food[],blocked:Set<string>,previous?:string,random:()=>number=Math.random,category:CombinationKind=''):MealDish {
  const eligible=foods.filter(i=>i.ingredient_category!=='seasoning'&&!i.is_hidden&&!i.deleted_at);
  let selected:Food[]|undefined,n=0,fallback:Food[]|undefined;
  for(let a=0;a<eligible.length;a++)for(let b=a+1;b<eligible.length;b++){
    const pair=[eligible[a]!,eligible[b]!],id=combinationId(pair.map(i=>i.id),category);
    if(blocked.has(id)||!matchesKind(pair,category))continue;
    if(id===previous){fallback=pair;continue;}
    if(random()<1/++n)selected=pair;
  }
  if(!selected)selected=fallback;
  if(!selected)throw new Error('当前类型没有其他组合，请选择其他类型或补充相应的非调料食材。');
  return buildCombination(selected,category);
}

export async function randomCombination(db:DB,selectedIds:string[]=[],previous?:string,category:CombinationKind=''):Promise<MealDish>{
  const date=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  const records=await db.getAllAsync<{dishes:string}>('SELECT dishes FROM meal_records WHERE deleted_at IS NULL AND meal_date>=? AND meal_date<=?',recentDayStart(date),date);
  const blocked=new Set(selectedIds);
  function blockDish(d:Pick<MealDish,'category_id'|'ingredients'|'combination_kind'>){
    const main=d.ingredients.filter(i=>i.is_main);if(main.length!==2)return;
    const kind=(d.combination_kind||d.category_id) as CombinationKind;
    const ids=main.map(i=>i.ingredient_id);blocked.add(combinationId(ids,kind));
    if(['meat','vegetable','hearty',''].includes(kind)){blocked.add(combinationId(ids));blocked.add(combinationId(ids,'hearty'));}
  }
  for(const id of selectedIds){
    if(id.startsWith('combo:')){const row=await db.getFirstAsync<{value:string}>('SELECT value FROM local_metadata WHERE key=?',`rule_combination:${id}`);if(row)blockDish(JSON.parse(row.value));continue;}
    const recipe=await db.getFirstAsync<{category_id:string}>('SELECT category_id FROM recipes WHERE id=?',id);
    const main=await db.getAllAsync<{ingredient_id:string}>('SELECT ingredient_id FROM recipe_ingredients WHERE recipe_id=? AND is_main=1',id);
    if(recipe)blockDish({category_id:recipe.category_id,ingredients:main.map(i=>({...i,name:'',is_main:true,quantity:null,unit:null}))});
  }
  for(const record of records)for(const d of JSON.parse(record.dishes) as MealDish[])blockDish(d);
  const foods=await db.getAllAsync<Food>('SELECT id,name,ingredient_category,is_hidden,deleted_at FROM ingredients WHERE deleted_at IS NULL');
  return chooseCombination(foods,blocked,previous,Math.random,category);
}

export async function storeCombination(db:DB,ids:unknown,kind:CombinationKind=''):Promise<MealDish>{
  if(!Array.isArray(ids)||ids.length!==2||ids.some(id=>typeof id!=='string'))throw new Error('请选择两个不同的非调料食材');
  const foods:Food[]=[];
  for(const id of ids){const food=await db.getFirstAsync<Food>('SELECT id,name,ingredient_category,is_hidden,deleted_at FROM ingredients WHERE id=?',id);if(!food)throw new Error('食材已删除，请重新随机组合');foods.push(food);}
  const dish=buildCombination(foods,kind);
  await db.runAsync('INSERT OR REPLACE INTO local_metadata(key,value) VALUES (?,?)',`rule_combination:${dish.recipe_id}`,JSON.stringify(dish));
  return dish;
}

export async function readCombination(db:DB,id:string):Promise<MealDish|null>{
  if(!id.startsWith('combo:'))return null;
  const row=await db.getFirstAsync<{value:string}>('SELECT value FROM local_metadata WHERE key=?',`rule_combination:${id}`);
  if(!row)throw new Error('组合菜已失效，请重新加入本餐');
  const dish=JSON.parse(row.value) as MealDish;
  for(const i of dish.ingredients){const food=await db.getFirstAsync<Food>('SELECT id,name,ingredient_category,is_hidden,deleted_at FROM ingredients WHERE id=?',i.ingredient_id);if(!food||food.deleted_at||food.is_hidden||food.ingredient_category==='seasoning')throw new Error('组合中的食材已变化，请重新组合');}
  return dish;
}
