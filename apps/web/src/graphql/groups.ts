import { gql } from "@apollo/client";

export const GROUPS_QUERY = gql`
  query Groups($limit: Int, $offset: Int, $search: String, $sort: GroupSort) {
    groups(limit: $limit, offset: $offset, search: $search, sort: $sort) {
      id name memberCount billCount lastActivityAt
    }
  }
`;

export const GROUP_DETAIL_QUERY = gql`
  query GroupDetail($id: ID!) {
    group(id: $id) {
      id name ownerId memberCount billCount
      members { id role displayName user { id name } }
      bills(limit: 5) { id title status currency totalCents }
    }
  }
`;

export const CREATE_GROUP = gql`
  mutation CreateGroup($input: CreateGroupInput!) {
    createGroup(input: $input) {
      id
      name
      ownerId
      createdAt
    }
  }
`;

export const ADD_GROUP_MEMBER = gql`
  mutation AddGroupMember($input: AddGroupMemberInput!) {
    addGroupMember(input: $input) {
      id
      groupId
      role
      displayName
      user {
        id
        name
      }
    }
  }
`;

export const REMOVE_GROUP_MEMBER = gql`
  mutation RemoveGroupMember($input: RemoveGroupMemberInput!) {
    removeGroupMember(input: $input)
  }
`;

export const CREATE_GROUP_INVITE = gql`
  mutation CreateGroupInvite($groupId: ID!) {
    createGroupInvite(groupId: $groupId)
  }
`;

export const JOIN_GROUP = gql`
  mutation JoinGroup($code: String!) {
    joinGroup(code: $code) { id name }
  }
`;
