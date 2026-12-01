import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { allPages, errorText, useApi } from './api';
import { SearchBox, l } from './library-ui';
import { Button, colors, Loading, Notice, s } from './ui';
import { ingredientCategories } from './types';
import type { Ingredient, IngredientCategory } from './types';

export function IngredientCategoryPicker({category,chosen,onToggle,onClose}:{category:IngredientCategory;chosen:Ingredient[];onToggle:(i:Ingredient)=>void;onClose:()=>void}){
  const api=useApi();const [query,setQuery]=useState(''),[items,setItems]=useState<Ingredient[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  useEffect(()=>{let current=true;setLoading(true);setError('');const timer=setTimeout(()=>{
    allPages<Ingredient>(api.request,`/ingredients?ingredient_category=${category}&q=${encodeURIComponent(query.trim())}`).then(value=>{if(current)setItems(value);}).catch(e=>{if(current)setError(errorText(e));}).finally(()=>{if(current)setLoading(false);});
    },150);return()=>{current=false;clearTimeout(timer);};},[category,query,api.request]);
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}><View style={l.overlay}><Pressable accessibilityRole="button" accessibilityLabel="关闭食材选择" onPress={onClose} style={{position:'absolute',top:0,bottom:0,left:0,right:0}}/><SafeAreaView edges={['bottom','left','right']} style={[l.sheet,{height:'70%',maxHeight:'85%',gap:8}]}>
    <View style={s.between}><Text style={s.section}>{ingredientCategories[category]}</Text><Text style={s.caption}>已选{chosen.length}种</Text><Pressable accessibilityRole="button" accessibilityLabel="关闭食材选择" onPress={onClose} style={l.iconButton}><Ionicons name="close" size={22} color={colors.green}/></Pressable></View>
    <SearchBox value={query} onChange={setQuery} placeholder="搜索食材或别名"/>
    <ScrollView style={{flex:1}} keyboardShouldPersistTaps="handled">{loading?<Loading/>:error?<Notice text={error} error/>:items.length?items.map(i=>{const selected=chosen.some(c=>c.id===i.id);return <Pressable key={i.id} accessibilityRole="checkbox" accessibilityState={{checked:selected}} accessibilityLabel={i.name} onPress={()=>onToggle(i)} style={{minHeight:46,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderColor:colors.line,paddingHorizontal:8}}><Text style={{fontSize:16,color:colors.ink}}>{i.name}</Text><Ionicons name={selected?'checkbox':'square-outline'} size={23} color={selected?colors.green:colors.muted}/></Pressable>;}):<Text style={s.caption}>没有找到食材</Text>}</ScrollView>
    <Button label="选好了" onPress={onClose}/>
  </SafeAreaView></View></Modal>;
}
