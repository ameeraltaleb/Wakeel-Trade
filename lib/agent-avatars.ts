'use client';

import type { StaticImageData } from 'next/image';
import tariqAvatar from '@/src/assets/images/agent_tariq_technical_1796839481215.jpg';
import nouraAvatar from '@/src/assets/images/agent_noura_news_1796839482673.jpg';
import faisalAvatar from '@/src/assets/images/agent_faisal_executor_1796839481588.jpg';
import type { AgentRole } from './types';

export const AGENT_AVATARS: Record<AgentRole, StaticImageData> = {
  technical: tariqAvatar,
  news: nouraAvatar,
  executor: faisalAvatar,
};
