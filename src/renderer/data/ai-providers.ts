// AI Provider 配置 - 参考 CodeWhale 的 ProviderDefaults 设计
// 每个厂商的默认配置：Base URL、默认模型、可用模型列表

export interface ProviderConfig {
  id: string;
  name: string;
  nameCn: string;
  baseUrl: string;
  defaultModel: string;
  models: ModelInfo[];
  authType: 'bearer' | 'api-key' | 'none';
  apiKeyEnvVar: string;
  description: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  nameCn: string;
  description: string;
  supportsTools: boolean;
  supportsReasoning: boolean;
  supportsTemperature?: boolean; // 是否支持自定义 temperature（部分 reasoning 模型不支持）
}

export const PROVIDER_CONFIGS: ProviderConfig[] = [
  {
    id: 'kimi',
    name: 'Moonshot',
    nameCn: 'Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'kimi-k2.5',
    authType: 'bearer',
    apiKeyEnvVar: 'KIMI_API_KEY',
    description: '月之暗面 Kimi AI',
    models: [
      {
        id: 'kimi-k2.5',
        name: 'kimi-k2.5',
        nameCn: 'Kimi K2.5',
        description: 'Kimi 最新旗舰模型，超长上下文',
        supportsTools: true,
        supportsReasoning: true
      },
      {
        id: 'kimi-k2',
        name: 'kimi-k2',
        nameCn: 'Kimi K2',
        description: 'Kimi 通用大模型',
        supportsTools: true,
        supportsReasoning: true
      },
      {
        id: 'moonshot-v1-8k',
        name: 'moonshot-v1-8k',
        nameCn: 'Moonshot V1 8K',
        description: '旧版通用模型',
        supportsTools: true,
        supportsReasoning: false
      },
      {
        id: 'moonshot-v1-32k',
        name: 'moonshot-v1-32k',
        nameCn: 'Moonshot V1 32K',
        description: '长上下文模型',
        supportsTools: true,
        supportsReasoning: false
      },
      {
        id: 'moonshot-v1-128k',
        name: 'moonshot-v1-128k',
        nameCn: 'Moonshot V1 128K',
        description: '超长上下文模型',
        supportsTools: true,
        supportsReasoning: false
      }
    ]
  },
  {
    id: 'kimi-code',
    name: 'Kimi Code',
    nameCn: 'Kimi Code',
    baseUrl: 'https://api.kimi.com/coding/v1',
    defaultModel: 'kimi-for-coding',
    authType: 'api-key',
    apiKeyEnvVar: 'KIMI_CODE_API_KEY',
    description: 'sk-kimi-xxx 密钥专用',
    models: [
      {
        id: 'kimi-for-coding',
        name: 'kimi-for-coding',
        nameCn: 'Kimi Code 模型',
        description: 'Kimi Code 编程专用模型',
        supportsTools: true,
        supportsReasoning: true
      }
    ]
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    nameCn: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/beta',
    defaultModel: 'deepseek-chat',
    authType: 'bearer',
    apiKeyEnvVar: 'DEEPSEEK_API_KEY',
    description: '深度求索 AI',
    models: [
      {
        id: 'deepseek-chat',
        name: 'deepseek-chat',
        nameCn: 'DeepSeek Chat',
        description: '通用对话模型',
        supportsTools: true,
        supportsReasoning: false
      },
      {
        id: 'deepseek-reasoner',
        name: 'deepseek-reasoner',
        nameCn: 'DeepSeek Reasoner',
        description: '深度推理模型',
        supportsTools: true,
        supportsReasoning: true
      }
    ]
  },
  {
    id: 'zai',
    name: 'Z.AI',
    nameCn: '智谱 AI',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-plus',
    authType: 'bearer',
    apiKeyEnvVar: 'ZAI_API_KEY',
    description: '智谱 AI (GLM)',
    models: [
      {
        id: 'glm-4-plus',
        name: 'glm-4-plus',
        nameCn: 'GLM 4 Plus',
        description: '智谱旗舰模型',
        supportsTools: true,
        supportsReasoning: true
      },
      {
        id: 'glm-4-flash',
        name: 'glm-4-flash',
        nameCn: 'GLM 4 Flash',
        description: '智谱快速模型',
        supportsTools: true,
        supportsReasoning: false
      },
      {
        id: 'glm-4-long',
        name: 'glm-4-long',
        nameCn: 'GLM 4 Long',
        description: '长上下文模型',
        supportsTools: true,
        supportsReasoning: false
      },
      {
        id: 'glm-4-air',
        name: 'glm-4-air',
        nameCn: 'GLM 4 Air',
        description: '轻量模型',
        supportsTools: true,
        supportsReasoning: false
      }
    ]
  },
  {
    id: 'openai',
    name: 'OpenAI',
    nameCn: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o',
    authType: 'bearer',
    apiKeyEnvVar: 'OPENAI_API_KEY',
    description: 'OpenAI API',
    models: [
      {
        id: 'gpt-4o',
        name: 'gpt-4o',
        nameCn: 'GPT-4o',
        description: '最新多模态模型',
        supportsTools: true,
        supportsReasoning: true
      },
      {
        id: 'gpt-4o-mini',
        name: 'gpt-4o-mini',
        nameCn: 'GPT-4o Mini',
        description: '经济型快速模型',
        supportsTools: true,
        supportsReasoning: true
      },
      {
        id: 'gpt-4-turbo',
        name: 'gpt-4-turbo',
        nameCn: 'GPT-4 Turbo',
        description: 'GPT-4 快速版',
        supportsTools: true,
        supportsReasoning: true
      },
      {
        id: 'gpt-3.5-turbo',
        name: 'gpt-3.5-turbo',
        nameCn: 'GPT-3.5 Turbo',
        description: '经济型模型',
        supportsTools: true,
        supportsReasoning: false
      }
    ]
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    nameCn: 'Claude',
    baseUrl: 'https://api.anthropic.com',
    defaultModel: 'claude-3-5-sonnet-20241022',
    authType: 'bearer',
    apiKeyEnvVar: 'ANTHROPIC_API_KEY',
    description: 'Anthropic Claude',
    models: [
      {
        id: 'claude-3-5-sonnet-20241022',
        name: 'claude-3-5-sonnet-20241022',
        nameCn: 'Claude 3.5 Sonnet',
        description: 'Claude 智能版',
        supportsTools: true,
        supportsReasoning: true
      },
      {
        id: 'claude-3-opus-20240229',
        name: 'claude-3-opus-20240229',
        nameCn: 'Claude 3 Opus',
        description: 'Claude 最强版',
        supportsTools: true,
        supportsReasoning: true
      }
    ]
  },
  {
    id: 'siliconflow',
    name: 'SiliconFlow',
    nameCn: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    authType: 'bearer',
    apiKeyEnvVar: 'SILICONFLOW_API_KEY',
    description: 'SiliconFlow 国产大模型聚合',
    models: [
      {
        id: 'deepseek-ai/DeepSeek-V3',
        name: 'DeepSeek-V3',
        nameCn: 'DeepSeek V3',
        description: 'DeepSeek 旗舰',
        supportsTools: true,
        supportsReasoning: true
      },
      {
        id: 'deepseek-ai/DeepSeek-R1',
        name: 'DeepSeek-R1',
        nameCn: 'DeepSeek R1',
        description: 'DeepSeek 推理版',
        supportsTools: true,
        supportsReasoning: true
      },
      {
        id: 'Qwen/Qwen2.5-72B-Instruct',
        name: 'Qwen2.5-72B-Instruct',
        nameCn: '通义千问 2.5 72B',
        description: '阿里通义千问',
        supportsTools: true,
        supportsReasoning: true
      }
    ]
  },
  {
    id: 'custom',
    name: 'Custom',
    nameCn: '自定义',
    baseUrl: '',
    defaultModel: '',
    authType: 'bearer',
    apiKeyEnvVar: 'CUSTOM_API_KEY',
    description: '自定义 OpenAI 兼容 API',
    models: []
  }
];

// 获取厂商配置
export function getProviderConfig(providerId: string): ProviderConfig | undefined {
  return PROVIDER_CONFIGS.find(p => p.id === providerId);
}

// 获取厂商的模型列表
export function getProviderModels(providerId: string): ModelInfo[] {
  const config = getProviderConfig(providerId);
  return config?.models || [];
}

// 获取模型信息
export function getModelInfo(providerId: string, modelId: string): ModelInfo | undefined {
  const models = getProviderModels(providerId);
  return models.find(m => m.id === modelId);
}

// 获取厂商默认配置
export function getProviderDefaults(providerId: string): { baseUrl: string; model: string } | null {
  const config = getProviderConfig(providerId);
  if (!config) return null;
  return {
    baseUrl: config.baseUrl,
    model: config.defaultModel
  };
}

// 厂商列表（用于下拉选择）
export const PROVIDER_OPTIONS = PROVIDER_CONFIGS.map(p => ({
  id: p.id,
  name: p.nameCn,
  description: p.description
}));
