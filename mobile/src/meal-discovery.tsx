import { GlobalIngredientSearch } from './global-ingredient-search';
import Ionicons from '@expo/vector-icons/Ionicons';
import { IngredientCategoryPicker } from './ingredient-category-picker';
import { ingredientCategories } from './types';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { errorText, useApi } from './api';
import { requestKey, useMenu } from './menu-draft';
import { CategoryTabs, l } from './library-ui';
import { Button, colors, Loading, Notice, s } from './ui';
import { RecipeTags } from './tags';
import type { Ingredient, IngredientCategory, MealDish, PlanningSettings } from './types';
import type { PantryMatch } from './local/discovery';

export function MealDiscovery({ kind, planning, onClose }: { kind:'random'|'pantry'; planning:PlanningSettings; onClose:()=>void }) {
  const api=useApi(),menu=useMenu();
  const [selector,setSelector]=useState<IngredientCategory>();
  const [category,setCategory]=useState('');
  const [chosen,setChosen]=useState<Ingredient[]>([]),[loaded,setLoaded]=useState(false);
  const [random,setRandom]=useState<MealDish>(),[matches,setMatches]=useState<{ready:PantryMatch[];missingOne:PantryMatch[]}>();
  const [tab,setTab]=useState('ready'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[info,setInfo]=useState('');
  const alive=useRef(true),seq=useRef(0),adding=useRef(false);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;seq.current++;};},[]);
  useEffect(()=>{if(kind!=='pantry')return;let active=true;(async()=>{
    const stored=JSON.parse(await AsyncStorage.getItem('pantry-ingredient-ids-v1')||'[]');
    const ids=Array.isArray(stored)?stored.filter((id:unknown)=>typeof id==='string').slice(0,100):[];
    const values=await Promise.all(ids.map((id:string)=>api.request<Ingredient>(`/ingredients/${encodeURIComponent(id)}`).catch(()=>null)));
    if(active)setChosen(values.filter((i):i is Ingredient=>!!i&&!i.is_hidden));
  })().catch(()=>{if(active)setInfo('上次食材选择未能读取，请重新选择。');}).finally(()=>{if(active)setLoaded(true);});return()=>{active=false;};},[kind,api.request]);
  useEffect(()=>{if(kind==='pantry'&&loaded)AsyncStorage.setItem('pantry-ingredient-ids-v1',JSON.stringify(chosen.map(i=>i.id))).catch(()=>setInfo('本次食材选择暂未保存，下次可能需要重新选择。'));},[chosen,loaded,kind]);
  async function searchRandom(previous?:string) {
    const turn=++seq.current;setBusy(true);setError('');setRandom(undefined);
    try{const dish=await api.request<MealDish>('/recommendations/discover',{method:'POST',body:JSON.stringify({category_id:category,previous_id:previous,selected_recipe_ids:menu.draft.recipeIds,allow_nonseasonal:planning.allow_nonseasonal})});if(alive.current&&seq.current===turn)setRandom(dish);}
    catch(e){if(alive.current&&seq.current===turn)setError(errorText(e));}finally{if(alive.current&&seq.current===turn)setBusy(false);}
  }
  useEffect(()=>{if(kind==='random')void searchRandom();},[kind,category]);
  function toggle(item:Ingredient){if(busy||!loaded)return;setMatches(undefined);setChosen(old=>old.some(i=>i.id===item.id)?old.filter(i=>i.id!==item.id):old.length<100?[...old,item]:old);}
  function clearPantry(){if(busy||!loaded)return;setChosen([]);setMatches(undefined);setTab('ready');setError('');setInfo('');}
  async function match(){if(busy)return;setBusy(true);setError('');setMatches(undefined);try{const value=await api.request<{ready:PantryMatch[];missingOne:PantryMatch[]}>('/recommendations/pantry',{method:'POST',body:JSON.stringify({ingredient_ids:chosen.map(i=>i.id),selected_recipe_ids:menu.draft.recipeIds,allow_nonseasonal:planning.allow_nonseasonal})});if(alive.current){setMatches(value);setTab(value.ready.length?'ready':'missingOne');}}catch(e){if(alive.current)setError(errorText(e));}finally{if(alive.current)setBusy(false);}}
  async function add(dish:MealDish){if(busy||adding.current||menu.draft.recipeIds.includes(dish.recipe_id))return;if(menu.draft.recipeIds.length>=20){Alert.alert('本餐最多20道菜');return;}
    adding.current=true;setBusy(true);setError('');
    try{
      const selected=dish.source==='rule_combination'?await api.request<MealDish>('/recommendations/combination',{method:'POST',body:JSON.stringify({ingredient_ids:dish.ingredients.map(i=>i.ingredient_id),combination_kind:dish.combination_kind||''})}):dish;
      if(!alive.current)return;
      menu.setDraft(old=>old.recipeIds.includes(selected.recipe_id)||old.recipeIds.length>=20?old:{...old,planning,people:planning.people_count,manualAdjustment:true,outgoing:undefined,requestKey:requestKey(),recipeIds:[...old.recipeIds,selected.recipe_id],dishes:[...old.dishes,selected]});
    }catch(e){if(alive.current)setError(errorText(e));}finally{adding.current=false;if(alive.current)setBusy(false);}
  }
  function remove(recipeId:string){
    if(busy||adding.current)return;
    setError('');
    menu.setDraft(old=>({...old,manualAdjustment:true,outgoing:undefined,requestKey:requestKey(),recipeIds:old.recipeIds.filter(id=>id!==recipeId),dishes:old.dishes.filter(d=>d.recipe_id!==recipeId)}));
  }
  const list=matches?(tab==='ready'?matches.ready:matches.missingOne):[];
  return <Modal visible animationType="slide" transparent onRequestClose={onClose}><View style={l.overlay}><Pressable accessibilityRole="button" accessibilityLabel="关闭" onPress={onClose} style={{position:'absolute',top:0,bottom:0,left:0,right:0}}/><SafeAreaView edges={['bottom','left','right']} style={[l.sheet,{height:kind==='pantry'?'92%':undefined,maxHeight:'92%',gap:10}]}>
    <View style={[s.between,{marginBottom:kind==='pantry'?-4:0}]}><Text style={[s.section,{flex:1}]}>{kind==='random'?'脑洞一道菜':'家里有啥'}</Text>{kind==='pantry'&&<Pressable accessibilityRole="button" accessibilityLabel="清空已选食材和匹配结果" accessibilityState={{disabled:busy||!loaded||!chosen.length&&!matches}} disabled={busy||!loaded||!chosen.length&&!matches} onPress={clearPantry} style={{minHeight:36,minWidth:52,paddingHorizontal:10,borderWidth:1,borderColor:colors.line,borderRadius:9,justifyContent:'center',alignItems:'center',opacity:busy||!loaded||!chosen.length&&!matches?0.4:1}}><Text style={{fontSize:13,color:colors.green}}>清空</Text></Pressable>}<Pressable accessibilityRole="button" accessibilityLabel="关闭" onPress={onClose} style={l.iconButton}><Text style={s.body}>✕</Text></Pressable></View>
    {kind==='random'&&<Text style={s.caption}>随机挑选两种非调料食材</Text>}
    {!!error&&<Notice text={error} error/>}{!!info&&<Text accessibilityLiveRegion="polite" style={[s.caption,{color:colors.green}]}>{info}</Text>}
    {kind==='random'?<>
      <CategoryTabs selected={category} onSelect={value=>{if(!busy)setCategory(value);}} options={[{value:'',label:'不限'},{value:'meat',label:'荤菜'},{value:'vegetable',label:'素菜'},{value:'soup',label:'汤'},{value:'staple',label:'主食'},{value:'hearty',label:'硬菜'},{value:'fruit',label:'水果'},{value:'dessert',label:'甜点'}]}/>
      <ScrollView contentContainerStyle={{gap:12,paddingVertical:8}}>
        {busy&&!random&&<Loading/>}{random&&<View style={[s.card,{gap:10}]}><Text style={s.caption}>今天试试这个组合？</Text><View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8}}><Text style={s.section}>{random.name}</Text><RecipeTags recipe={random} small/></View><Text style={s.caption}>{random.ingredients.map(i=>i.name).join(' ＋ ')}</Text></View>}
      </ScrollView><View style={s.row}><View style={{flex:1}}><Button label="再来一道" secondary busy={busy} onPress={()=>searchRandom(random?.recipe_id)}/></View><View style={{flex:1}}><Button label={random&&menu.draft.recipeIds.includes(random.recipe_id)?'已加入':'加入本餐'} disabled={!random||busy||!!random&&menu.draft.recipeIds.includes(random.recipe_id)} onPress={()=>random&&add(random)}/></View></View>
    </>:<>
      <GlobalIngredientSearch chosen={chosen} onToggle={toggle} disabled={busy||!loaded}/>
      <View style={{flexDirection:'row',alignItems:'center',gap:8}}><ScrollView horizontal style={{height:44,flex:1}} showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:5,alignItems:'center'}}>{(Object.entries(ingredientCategories) as [IngredientCategory,string][]).map(([id,name])=>{const count=chosen.filter(i=>(i.ingredient_category||'other')===id).length;return <Pressable key={id} accessibilityRole="button" accessibilityLabel={`选择${name}`} disabled={busy||!loaded} onPress={()=>setSelector(id)} style={{minHeight:40,paddingHorizontal:9,flexDirection:'row',alignItems:'center',gap:4,borderWidth:1,borderColor:colors.line,borderRadius:9,backgroundColor:count?'#E7EEF3':colors.paper}}><Text style={{color:colors.ink,fontSize:14}}>{name}{count?` ${count}`:''}</Text><Ionicons name="chevron-down" size={14} color={colors.green}/></Pressable>;})}</ScrollView><Text style={[s.caption,{fontSize:12}]}>已选{chosen.length}种</Text></View>
      {!!chosen.length&&<ScrollView horizontal style={{height:44,flexGrow:0,width:'100%'}} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:6,alignItems:'center'}}>{chosen.map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`移除${item.name}`} disabled={busy} onPress={()=>toggle(item)} style={{minHeight:40,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:10,borderRadius:10,backgroundColor:colors.pale,borderWidth:1,borderColor:colors.line}}><Text style={{fontSize:14,color:colors.ink}}>{item.name}</Text><Ionicons name="close-circle" size={17} color={colors.green}/></Pressable>)}</ScrollView>}
      <Pressable accessibilityRole="button" accessibilityLabel="看看能做什么" accessibilityState={{disabled:busy||!chosen.length||!loaded,busy}} disabled={busy||!chosen.length||!loaded} onPress={match} style={({pressed})=>({minHeight:42,paddingVertical:9,paddingHorizontal:18,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:colors.green,opacity:busy||!chosen.length||!loaded?0.5:pressed?0.75:1})}>{busy?<ActivityIndicator color={colors.paper}/>:<Text style={{fontSize:15,fontWeight:'700',color:colors.paper}}>看看能做什么</Text>}</Pressable>
      {matches&&<View style={{flexDirection:'row',width:'100%',gap:4}}>{[{value:'ready',label:`可直接做（${matches.ready.length}）`},{value:'missingOne',label:`还差一样（${matches.missingOne.length}）`}].map(option=><Pressable key={option.value} accessibilityRole="tab" accessibilityState={{selected:tab===option.value}} onPress={()=>setTab(option.value)} style={{flex:1,minHeight:40,paddingVertical:8,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:tab===option.value?colors.green:'transparent'}}><Text style={{fontSize:15,fontWeight:'600',color:tab===option.value?colors.paper:colors.ink,textAlign:'center'}}>{option.label}</Text></Pressable>)}</View>}
      <ScrollView style={{flex:1}} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:6,paddingBottom:8}}>{list.map(({dish,missing})=><View key={dish.recipe_id} style={[l.card,{paddingVertical:6,paddingHorizontal:10,gap:8}]}><View style={{flex:1,gap:2}}><View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6}}><Text style={[l.name,{fontSize:16,lineHeight:22}]}>{dish.name}</Text><RecipeTags recipe={dish} small/></View><Text style={[l.detail,{fontSize:12,lineHeight:18}]}>{dish.ingredients.filter(i=>i.is_main).map(i=>i.name).join(' · ')}</Text>{!!missing.length&&<Text style={{color:colors.accent,fontSize:12,lineHeight:17}}>缺：{missing.join('、')}</Text>}</View><Pressable accessibilityRole="button" accessibilityLabel={`${menu.draft.recipeIds.includes(dish.recipe_id)?'从本餐移除':'加入'}${dish.name}`} accessibilityState={{disabled:busy,selected:menu.draft.recipeIds.includes(dish.recipe_id)}} disabled={busy} onPress={()=>menu.draft.recipeIds.includes(dish.recipe_id)?remove(dish.recipe_id):add(dish)} style={{minWidth:66,minHeight:40,paddingHorizontal:6,flexDirection:'row',gap:3,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:menu.draft.recipeIds.includes(dish.recipe_id)?'#C9D7BC':colors.line,borderRadius:9,backgroundColor:menu.draft.recipeIds.includes(dish.recipe_id)?colors.pale:colors.paper}}>{menu.draft.recipeIds.includes(dish.recipe_id)&&<Ionicons name="checkmark" size={15} color={colors.green}/>}<Text style={{color:colors.green,fontSize:13,fontWeight:menu.draft.recipeIds.includes(dish.recipe_id)?'600':'400'}}>{menu.draft.recipeIds.includes(dish.recipe_id)?'已加入':'加入'}</Text></Pressable></View>)}{matches&&!list.length&&<Notice text="没有匹配的菜谱，试试调整已选食材。"/>}</ScrollView>
      <Button label="返回本餐菜单" secondary onPress={onClose}/>
    </>}
  </SafeAreaView>{selector&&<IngredientCategoryPicker category={selector} chosen={chosen} onToggle={toggle} onClose={()=>setSelector(undefined)}/>}</View></Modal>;
}
