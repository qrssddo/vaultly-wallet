import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable } from 'react-native';
import { tr } from './i18n';

const timing = (value, toValue, duration) => Animated.timing(value,{toValue,duration,easing:Easing.out(Easing.cubic),useNativeDriver:true});

export function FadeIn({children, style}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(()=>{ timing(v,1,220).start(); },[]);
  return <Animated.View style={[style,{opacity:v,transform:[{translateY:v.interpolate({inputRange:[0,1],outputRange:[10,0]})}]}]}>{children}</Animated.View>;
}
export function Shake({trigger, children, style}) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    if (!trigger) return;
    x.setValue(0);
    Animated.sequence([-7,6,-4,0].map(to=>timing(x,to,45))).start();
  },[trigger]);
  return <Animated.View style={[style,{transform:[{translateX:x}]}]}>{children}</Animated.View>;
}
export function PressScale({children, style, label, disabled, onPress}) {
  const v = useRef(new Animated.Value(1)).current;
  return (
    <Animated.View style={{flex:1,transform:[{scale:v}]}}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr(label)} accessibilityState={{disabled:!!disabled}} disabled={disabled} onPress={onPress}
        onPressIn={()=>timing(v,0.97,140).start()} onPressOut={()=>timing(v,1,140).start()} style={[style,disabled&&{opacity:0.4}]}>{children}</Pressable>
    </Animated.View>
  );
}
// Fade singkat saat nilai (akun, jaringan, saldo) berganti
export function CrossFade({trigger, children}) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(()=>{ v.setValue(0.25); timing(v,1,200).start(); },[trigger]);
  return <Animated.View style={{opacity:v}}>{children}</Animated.View>;
}
export function Pulse({active, children}) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(()=>{
    if (!active) return;
    const loop = Animated.loop(Animated.sequence([timing(v,0.45,700),timing(v,1,700)]));
    loop.start();
    return ()=>{ loop.stop(); v.setValue(1); };
  },[active]);
  return <Animated.View style={{opacity:v}}>{children}</Animated.View>;
}
// Masuk dengan geser ke atas. Modal memakai animationType none agar saat lock hilang seketika.
export function SlideUp({children, style}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(()=>{ timing(v,1,200).start(); },[]);
  return <Animated.View style={[style,{opacity:v,transform:[{translateY:v.interpolate({inputRange:[0,1],outputRange:[40,0]})}]}]}>{children}</Animated.View>;
}
