export type AccessTier = 'public' | 'vip';
export type TitleType = 'movie' | 'series';

export interface VideoSource {
  quality: string;
  url: string;
  label?: string;
  sizeMb?: number;
}

export interface Episode {
  id: string;
  episodeNumber: number;
  title: string;
  synopsis?: string;
  durationMinutes?: number;
  thumbnailUrl?: string;
  videoSources: VideoSource[];
  bunnyPlayerUrl?: string;
  downloadUrl?: string;
  accessTier?: AccessTier;
  skipIntroSeconds?: number;
  skipRecapSeconds?: number;
}

export interface Season {
  id: string;
  seasonNumber: number;
  title: string;
  year?: number;
  episodes: Episode[];
}

export interface TitleItem {
  id: string;
  slug: string;
  title: string;
  type: TitleType;
  year: number;
  country?: string;
  durationMinutes?: number;
  rating?: number | null;
  maturityRating?: string;
  genres: string[];
  audioType?: string;
  narratorId?: string;
  director?: string;
  cast?: CastMember[];
  crew?: CrewMember[];
  synopsis: string;
  seoTitle?: string;
  seoDescription?: string;
  posterUrl?: string;
  backdropUrl?: string;
  trailerUrl?: string;
  posterArtStyle?: string;
  videoSources?: VideoSource[];
  bunnyPlayerUrl?: string;
  downloadUrl?: string;
  seasons?: Season[];
  accessTier: AccessTier;
  isPublished: boolean;
  views: number;
  likesCount?: number;
  averageRating?: number;
  ratingCount?: number;
  userLiked?: boolean;
  userRating?: number | null;
  isSpotlight?: boolean;
  isTrending?: boolean;
  isLatest?: boolean;
  isPopular?: boolean;
  skipIntroSeconds?: number;
  skipRecapSeconds?: number;
  seriesStatus?: 'ongoing' | 'completed';
  addedAt: string;
}

export interface CastMember {
  name: string;
  character?: string;
  photoUrl?: string;
}

export interface CrewMember {
  name: string;
  role?: string;
  photoUrl?: string;
}

export interface Narrator {
  id: string;
  name: string;
  handle: string;
  tagline: string;
  bio: string;
  specialtyGenres: string[];
  featuredQuote?: string;
  accentColor: string;
  avatarPreset?: string;
  avatarUrl?: string;
  followersCount?: number;
  isFollowedByUser?: boolean;
}

export interface NarratorVotesSummary {
  monthKey: string;
  counts: Array<{ narratorId: string; voteCount: number }>;
  userVotedNarratorId?: string | null;
}

export interface HomepageSectionConfig {
  id: string;
  label: string;
  enabled: boolean;
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  adsEnabled: boolean;
  adsenseClientId: string;
  bannerSlotId?: string;
  inlineSlotId?: string;
  adsTxtContent?: string;
  whatsappUrl?: string;
  whatsappChannelUrl?: string;
  whatsappChannelText?: string;
  instagramUrl?: string;
  youtubeUrl?: string;
  tiktokUrl?: string;
  contactPhone?: string;
  contactEmail?: string;
  vipNoticeText?: string;
  vipMonthlyPrice?: string;
  vipAnnualPrice?: string;
  vipMomoCode?: string;
  vipMomoName?: string;
  supportEnabled?: boolean;
  supportTitle?: string;
  supportMomoNumber?: string;
  supportMomoName?: string;
  supportAirtelNumber?: string;
  seoDefaultTitle?: string;
  seoDefaultDescription?: string;
  topTenTitleIds?: string[];
  homepageSections: HomepageSectionConfig[];
}

export interface WatchHistoryItem {
  titleId: string;
  episodeId?: string;
  progressSeconds: number;
  durationSeconds?: number;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  vipStatus: 'none' | 'pending' | 'active';
  vipPlan?: 'monthly' | 'annual' | string | null;
  vipExpiresAt?: string | null;
  myList: string[];
  watchLater: string[];
  watchHistory: WatchHistoryItem[];
  preferredGenres?: string[];
  preferredNarratorIds?: string[];
  createdAt: string;
}

export interface StoredUser extends PublicUser {
  passwordHash?: string;
  passwordSalt?: string;
}

export interface VipRequestItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  plan: string;
  paymentReference: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt?: string;
}

export interface CommentItem {
  id: string;
  titleId: string;
  userId: string;
  userName: string;
  body: string;
  parentId?: string | null;
  status: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  titleId: string;
  episodeId?: string | null;
  kind: string;
  title: string;
  message: string;
  createdAt: string;
  isRead?: boolean;
}

export interface SpotlightSelection {
  id: string;
  titleId: string;
  cadence: string;
  kicker: string;
  editorialNote: string;
  curatorName?: string | null;
  sortOrder: number;
  createdAt: string;
}

export interface RedCarpetPost {
  id: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  coverImageUrl?: string | null;
  relatedTitleId?: string | null;
  authorName?: string | null;
  isPublished: boolean;
  publishedAt: string;
}

export interface PremiereItem {
  id: string;
  title: string;
  type: TitleType;
  narratorId?: string | null;
  releaseDate: string;
  posterUrl?: string | null;
  trailerUrl?: string | null;
  synopsis: string;
  linkedTitleId?: string | null;
  accessTier: AccessTier;
  reminderCount?: number;
  hasReminder?: boolean;
  createdAt: string;
}

export interface CollectionItem {
  id: string;
  title: string;
  tagline: string;
  description: string;
  kind: string;
  narratorId?: string | null;
  coverUrl?: string | null;
  accentTone?: string | null;
  titleIds: string[];
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface MovieRequestItem {
  id: string;
  userId: string;
  userName: string;
  title: string;
  type: TitleType;
  year?: number | null;
  interpreterHint?: string | null;
  notes?: string | null;
  status: 'pending' | 'approved' | 'fulfilled' | 'declined';
  voteCount: number;
  hasVoted?: boolean;
  createdAt: string;
  reviewedAt?: string | null;
}

export interface AwardNominee {
  id: string;
  categoryId: string;
  targetId?: string | null;
  name: string;
  subtitle?: string | null;
  imageUrl?: string | null;
  voteCount: number;
}

export interface AwardCategory {
  id: string;
  cycleId: string;
  name: string;
  kind: string;
  nominees: AwardNominee[];
  userVotedNomineeId?: string | null;
}

export interface AwardCycle {
  id: string;
  title: string;
  seasonLabel: string;
  description?: string | null;
  status: string;
  closesAt?: string | null;
  categories: AwardCategory[];
}

export interface MediaFileRecord {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  fileName: string;
  storageProvider?: 'local' | 's3' | 'mediafire';
  remoteId?: string | null;
  streamUrl?: string | null;
  downloadUrl?: string | null;
  uploadStatus?: 'ready' | 'pending' | 'failed';
  availableOnDisk?: boolean;
  createdAt: string;
}

export interface WatchPartyMessage {
  id: string;
  partyCode: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface WatchPartyRoom {
  code: string;
  titleId: string;
  episodeId?: string | null;
  hostName: string;
  hostUserId?: string | null;
  currentSeconds: number;
  isPlaying: boolean;
  updatedAt: string;
  createdAt: string;
  messages?: WatchPartyMessage[];
}
