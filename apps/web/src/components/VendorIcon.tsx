import { KeyRound } from 'lucide-react';
import codexIcon from '@/assets/runtime-icons/codex.svg';
import claudeIcon from '@/assets/runtime-icons/claude.svg';
import geminiIcon from '@/assets/runtime-icons/gemini.svg';
import openaiIcon from '@/assets/runtime-icons/openai.svg';
import openrouterIcon from '@/assets/runtime-icons/openrouter.svg';
import opencodeIcon from '@/assets/runtime-icons/opencode.svg';
import volcengineIcon from '@/assets/runtime-icons/volcengine.svg';

// Brand SVGs use the same LobeHub assets and MIT license as the runtime icons.
export function VendorIcon({ vendor }: { vendor: string }) {
  const name = vendor.toLowerCase();
  const icon = name.includes('codex') ? codexIcon
    : name.includes('opencode') ? opencodeIcon
      : /volcengine|火山|方舟/.test(name) ? volcengineIcon
    : /claude|anthropic/.test(name) ? claudeIcon
      : /gemini|google/.test(name) ? geminiIcon
        : name.includes('openrouter') ? openrouterIcon
          : /openai|responses|chatgpt/.test(name) ? openaiIcon : null;
  if (!icon) return <KeyRound className="vendor-icon" aria-hidden="true" />;
  return <img src={icon} alt="" aria-hidden="true" className={`vendor-icon${
    icon === openaiIcon || icon === openrouterIcon ? ' vendor-icon-monochrome'
      : icon === opencodeIcon ? ' vendor-icon-light' : ''}`} />;
}
