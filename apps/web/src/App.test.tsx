import { InMemoryCache } from "@apollo/client";
import { MockedProvider } from "@apollo/client/testing";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { gql } from "@apollo/client";
import { AppProviders, routes } from "./App";
import { HEALTH_QUERY } from "./graphql/bill";

const ME_QUERY = gql`
  query Me {
    me {
      id
      email
      name
    }
  }
`;

const nowIso = new Date().toISOString();

const mocks = [
  {
    request: { query: HEALTH_QUERY },
    result: { data: { health: { ok: true, now: nowIso, __typename: "Health" } } },
  },
  {
    request: { query: ME_QUERY },
    result: { data: { me: null } },
  },
];

describe("App", () => {
  it("renders landing page with hero copy", async () => {
    const router = createMemoryRouter([
      {
        element: <AppProviders />,
        children: routes,
      },
    ], { initialEntries: ["/"] });

    render(
      <MockedProvider mocks={mocks} cache={new InMemoryCache()}>
        <RouterProvider router={router} />
      </MockedProvider>,
    );

    // Check for landing page content
    expect(screen.getByRole("heading", { name: /Split bills/i })).toBeInTheDocument();
    expect(screen.getByText(/Get started/i)).toBeInTheDocument();
  });

  it("renders auth page at /auth route", () => {
    const router = createMemoryRouter([
      {
        element: <AppProviders />,
        children: routes,
      },
    ], { initialEntries: ["/auth"] });

    render(
      <MockedProvider mocks={mocks} cache={new InMemoryCache()}>
        <RouterProvider router={router} />
      </MockedProvider>,
    );

    // Look for the auth form heading
    expect(screen.getByText(/Welcome back/i)).toBeInTheDocument();
  });
});
