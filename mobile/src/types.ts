export interface Contact { domain: string; company: string | null; category: string | null; timestamp: string; status: 'default' | 'allowed' | 'blocked' | 'error'; app?: string }
export interface CompanySummary { company: string; category: string; hits: number; domains: string[]; apps: string[]; lastSeen: string }
export interface Summary { totalRequests: number; trackerRequests: number; companies: CompanySummary[]; updatedAt: string }
export interface CaptureConfig { profileId: string; apiKey: string }
