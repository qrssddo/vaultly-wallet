// Vaultly mark: heksagon brankas dengan motif V. Geometri sama dengan assets/*.png
import React from 'react';
import Svg, { Defs, LinearGradient, Stop, Path } from 'react-native-svg';
import { GRADIENT } from './theme';

export const Mark = ({size = 88}) => (
  <Svg width={size} height={size} viewBox="0 0 88 88">
    <Defs><LinearGradient id="vm" x1="0" y1="0" x2="88" y2="88" gradientUnits="userSpaceOnUse">
      {GRADIENT.map((c,i)=><Stop key={c} offset={i/2} stopColor={c}/>)}</LinearGradient></Defs>
    <Path d="M44 4 L79 24 L79 64 L44 84 L9 64 L9 24 Z" fill="url(#vm)"/>
    <Path d="M24 29 L36 29 L44 49 L52 29 L64 29 L48 64 L40 64 Z" fill="#FFFFFF"/>
  </Svg>
);
