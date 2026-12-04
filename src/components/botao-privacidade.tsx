/** O olho no cabeçalho das abas: liga e desliga o modo privacidade. */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';

import { alternarPrivacidade, usePrivacidade } from '@/data/privacidade';
import { space, TARGET_MIN, useTheme } from '@/design/theme';

export function BotaoPrivacidade() {
  const t = useTheme();
  const oculto = usePrivacidade();
  return (
    <Pressable
      onPress={alternarPrivacidade}
      accessibilityRole="switch"
      accessibilityState={{ checked: oculto }}
      accessibilityLabel="Esconder valores"
      hitSlop={8}
      style={{
        minWidth: TARGET_MIN,
        minHeight: TARGET_MIN,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: space[2],
      }}>
      <Ionicons name={oculto ? 'eye-off-outline' : 'eye-outline'} size={22} color={t.text} />
    </Pressable>
  );
}
