import { gql } from "@apollo/client";

export const GROUPS_QUERY = gql`
  query Groups {
    me {
      id
      email
      name
    }
    groups {
      id
      name
      ownerId
      createdAt
      members {
        id
        role
        displayName
        user {
          id
          name
        }
      }
      bills {
        id
        title
        status
        currency
        createdAt
        participants {
          id
          displayName
        }
      }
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
