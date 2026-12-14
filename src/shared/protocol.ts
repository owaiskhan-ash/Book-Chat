import type {
  ChatMessageItem,
  FeedItem,
  ProductDropItem,
  RoomState,
  SystemNoticeItem,
  UserRole,
} from './dropEngine';

export type ClientEvent =
  | {
      type: 'hello';
      clientId: string;
      requestedRole: UserRole;
      displayName: string;
    }
  | {
      type: 'chat:send';
      clientMessageId: string;
      text: string;
      displayName: string;
      asRole: UserRole;
    }
  | {
      type: 'product:drop';
      clientDropId: string;
      title: string;
      price: string | number;
      note?: string;
      imageUrl?: string;
      displayName: string;
    }
  | {
      type: 'product:claim';
      dropId: string;
      buyerName: string;
    }
  | {
      type: 'product:relist';
      dropId: string;
    }
  | {
      type: 'room:clear';
    }
  | {
      type: 'room:seed';
    };

export type ServerEvent =
  | {
      type: 'room:init';
      state: RoomState;
      isAdmin: boolean;
      onlineCount: number;
    }
  | {
      type: 'presence:update';
      onlineCount: number;
    }
  | {
      type: 'feed:item';
      item: FeedItem;
    }
  | {
      type: 'product:claimed';
      drop: ProductDropItem;
      notice: SystemNoticeItem;
    }
  | {
      type: 'product:relisted';
      drop: ProductDropItem;
      notice: SystemNoticeItem;
    }
  | {
      type: 'claim:rejected';
      dropId: string;
      reason: string;
      existingDrop?: ProductDropItem;
    }
  | {
      type: 'room:reset';
      state: RoomState;
    }
  | {
      type: 'error';
      message: string;
    };

export type { ChatMessageItem, FeedItem, ProductDropItem, RoomState, SystemNoticeItem, UserRole };
