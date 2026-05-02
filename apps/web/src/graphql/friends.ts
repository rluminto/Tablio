import { gql } from "@apollo/client";

export const FRIENDS_QUERY = gql`
  query Friends {
    friends {
      id
      userId
      friendUserId
      status
      user {
        id
        email
        name
      }
      friend {
        id
        email
        name
      }
      createdAt
    }
    me {
      id
      email
      name
    }
  }
`;

export const PENDING_REQUESTS_QUERY = gql`
  query PendingFriendRequests {
    pendingFriendRequests {
      id
      userId
      friendUserId
      status
      user {
        id
        email
        name
      }
      friend {
        id
        email
        name
      }
      createdAt
    }
  }
`;

export const SEND_FRIEND_REQUEST = gql`
  mutation SendFriendRequest($input: SendFriendRequestInput!) {
    sendFriendRequest(input: $input) {
      id
      status
      friend {
        id
        email
        name
      }
    }
  }
`;

export const RESPOND_FRIEND_REQUEST = gql`
  mutation RespondFriendRequest($input: RespondFriendRequestInput!) {
    respondFriendRequest(input: $input) {
      id
      status
    }
  }
`;

export const REMOVE_FRIEND = gql`
  mutation RemoveFriend($friendshipId: ID!) {
    removeFriend(friendshipId: $friendshipId)
  }
`;
