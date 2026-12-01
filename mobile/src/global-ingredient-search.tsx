import { useEffect, useState } from 'react';
import { Keyboard, Pressable, ScrollView, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { allPages, errorText, useApi } from './api';
import { SearchBox } from './library-ui';
import { colors, Loading, Notice, s } from './ui';
import type { Ingredient } from './types';

export function GlobalIngredientSearch({chosen,onToggle,disabled=false}:{chosen:Ingredient[];onToggle:(ingredient:Ingredient)=>void;disabled?:boolean}){
  const api=useApi();const [query,setQuery]=useState(''),[items,setItems]=useState<Ingredient[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState('');
  const term=query.trim();
  useEffect(()=>{
    let active=true;setItems([]);setError('');
    if(!term){setLoading(false);return;}
    setLoading(true);
    const timer=setTimeout(()=>{
      // Deliberately no category parameter: this searches canonical names and aliases in the whole library.
      allPages<Ingredient>(api.request,`/ingredients?q=${encodeURIComponent(term)}`).then(value=>{if(active)setItems(value);}).catch(e=>{if(active)setError(errorText(e));}).finally(()=>{if(active)setLoading(false);});
    },180);
    return()=>{active=false;clearTimeout(timer);};
  },[term,api.request]);
  return <View style={{gap:4}}>
    <View pointerEvents={disabled?'none':'auto'} style={{opacity:disabled?0.5:1}}><SearchBox compact value={query} onChange={setQuery} placeholder="搜索全部食材或别名"/></View>
    {!!term&&(loading?<Loading/>:error?<Notice text={error} error/>:items.length?<ScrollView style={{maxHeight:170,flexGrow:0,borderWidth:1,borderColor:colors.line,borderRadius:10,backgroundColor:colors.paper}} keyboardShouldPersistTaps="handled">{items.map(item=>{const selected=chosen.some(i=>i.id===item.id);return <Pressable key={item.id} accessibilityRole="checkbox" accessibilityLabel={`全局搜索：${item.name}`} accessibilityState={{checked:selected}} disabled={disabled} onPress={()=>{onToggle(item);setQuery('');Keyboard.dismiss();}} style={{minHeight:44,paddingHorizontal:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderColor:colors.line}}><Text style={{fontSize:15,color:colors.ink}}>{item.name}</Text><Ionicons name={selected?'checkbox':'square-outline'} size={21} color={colors.green}/></Pressable>;})}</ScrollView>:<Text style={s.caption}>没有找到食材，试试其他名称或别名。</Text>)}
  </View>;
}
