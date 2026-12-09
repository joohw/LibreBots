import { SvgXml } from 'react-native-svg';
import { KeyRound } from 'lucide-react-native';
import icons from './vendor-artwork.json';

export function VendorIcon({ vendor, color = '#888' }: { vendor: string; color?: string }) {
  const value = vendor.toLowerCase();
  const key = value.includes('volc') || value.includes('火山') ? 'volcengine'
    : value.includes('claude') || value.includes('anthropic') ? 'claude'
      : value.includes('gemini') || value.includes('google') ? 'gemini'
        : value.includes('openrouter') ? 'openrouter'
          : value.includes('opencode') ? 'opencode'
            : value.includes('codex') || value.includes('chatgpt') ? 'codex'
              : value.includes('openai') || value.includes('responses') ? 'openai' : undefined;
  return key ? <SvgXml xml={icons[key]} width={22} height={22} color={color} /> : <KeyRound size={22} color={color} />;
}
