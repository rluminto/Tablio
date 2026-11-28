import { InMemoryCache } from "@apollo/client";
import { MockedProvider } from "@apollo/client/testing";
import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { AppProviders, routes } from "./App";
import { HEALTH_QUERY } from "./graphql/bill";
import { BILLS_QUERY } from "./graphql/dashboard";
import { FRIENDS_QUERY, PENDING_REQUESTS_QUERY } from "./graphql/friends";
import { GROUPS_QUERY } from "./graphql/groups";
import { ME_QUERY } from "./lib/auth-context";
import { APP_CAPABILITIES } from "./pages/AuthPage";

const nowIso = new Date().toISOString();
const authUser = { id: "user-1", email: "newgrad@example.com", name: "New Grad", emailVerified: true, isDemo: false };

const mocks = [
  {
    request: { query: HEALTH_QUERY },
    result: { data: { health: { ok: true, now: nowIso, __typename: "Health" } } },
  },
  {
    request: { query: ME_QUERY },
    result: { data: { me: null } },
  },
  {
    request: { query: APP_CAPABILITIES },
    result: { data: { appCapabilities: { accountEmailEnabled: true } } },
  },
];

describe("App", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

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
    expect(screen.getByLabelText("Bill currency")).toHaveValue("USD");
    expect(screen.getByText("Multi-currency")).toBeInTheDocument();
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

  it("renders password recovery routes", () => {
    const forgotRouter = createMemoryRouter([
      {
        element: <AppProviders />,
        children: routes,
      },
    ], { initialEntries: ["/auth/forgot-password"] });

    const { unmount } = render(
      <MockedProvider mocks={mocks} cache={new InMemoryCache()}>
        <RouterProvider router={forgotRouter} />
      </MockedProvider>,
    );

    expect(screen.getByRole("heading", { name: /Reset your password/i })).toBeInTheDocument();
    unmount();

    const resetRouter = createMemoryRouter([
      {
        element: <AppProviders />,
        children: routes,
      },
    ], { initialEntries: ["/auth/reset-password"] });

    render(
      <MockedProvider mocks={mocks} cache={new InMemoryCache()}>
        <RouterProvider router={resetRouter} />
      </MockedProvider>,
    );

    expect(screen.getByRole("heading", { name: /Choose a new password/i })).toBeInTheDocument();
  });

  it("renders email verification route", () => {
    const router = createMemoryRouter([
      {
        element: <AppProviders />,
        children: routes,
      },
    ], { initialEntries: ["/auth/verify-email"] });

    render(
      <MockedProvider mocks={mocks} cache={new InMemoryCache()}>
        <RouterProvider router={router} />
      </MockedProvider>,
    );

    expect(screen.getByRole("heading", { name: /Verify email/i })).toBeInTheDocument();
    expect(screen.getByText(/missing a valid token/i)).toBeInTheDocument();
  });

  it("shows field-level auth validation", () => {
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

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "not-an-email" } });
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(screen.getByText("Please enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true");
  });

  it("shows first-time dashboard starter path for authenticated users", async () => {
    window.localStorage.setItem("tablio.token", "test-token");

    const router = createMemoryRouter([
      {
        element: <AppProviders />,
        children: routes,
      },
    ], { initialEntries: ["/dashboard"] });

    render(
      <MockedProvider
        mocks={[
          {
            request: { query: ME_QUERY },
            result: { data: { me: authUser } },
            maxUsageCount: 2,
          },
          {
            request: { query: BILLS_QUERY, variables: { limit: 24, offset: 0 } },
            result: { data: { bills: [], groups: [], me: authUser } },
          },
        ]}
        cache={new InMemoryCache()}
      >
        <RouterProvider router={router} />
      </MockedProvider>,
    );

    expect(await screen.findByRole("heading", { name: /Your bills/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Split progress")).toBeInTheDocument();
    expect(screen.getByText("Create")).toBeInTheDocument();
    expect(screen.getByText("Assign")).toBeInTheDocument();
    expect(screen.getByText("Settle")).toBeInTheDocument();
    expect(await screen.findByText("Your first split starts here")).toBeInTheDocument();
  });

  it("shows dashboard query errors without also rendering the empty state", async () => {
    window.localStorage.setItem("tablio.token", "test-token");

    const router = createMemoryRouter([
      {
        element: <AppProviders />,
        children: routes,
      },
    ], { initialEntries: ["/dashboard"] });

    render(
      <MockedProvider
        mocks={[
          {
            request: { query: ME_QUERY },
            result: { data: { me: authUser } },
          },
          {
            request: { query: BILLS_QUERY, variables: { limit: 24, offset: 0 } },
            error: new Error("Dashboard offline"),
          },
        ]}
        cache={new InMemoryCache()}
      >
        <RouterProvider router={router} />
      </MockedProvider>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Dashboard offline");
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByText("Your first split starts here")).not.toBeInTheDocument();
  });

  it("shows groups query errors without also rendering the empty state", async () => {
    window.localStorage.setItem("tablio.token", "test-token");

    const router = createMemoryRouter([
      {
        element: <AppProviders />,
        children: routes,
      },
    ], { initialEntries: ["/groups"] });

    render(
      <MockedProvider
        mocks={[
          {
            request: { query: ME_QUERY },
            result: { data: { me: authUser } },
          },
          {
            request: { query: GROUPS_QUERY },
            error: new Error("Groups unavailable"),
          },
        ]}
        cache={new InMemoryCache()}
      >
        <RouterProvider router={router} />
      </MockedProvider>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Groups unavailable");
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByText("No groups yet")).not.toBeInTheDocument();
  });

  it("shows friends query errors without also rendering the empty state", async () => {
    window.localStorage.setItem("tablio.token", "test-token");

    const router = createMemoryRouter([
      {
        element: <AppProviders />,
        children: routes,
      },
    ], { initialEntries: ["/friends"] });

    render(
      <MockedProvider
        mocks={[
          {
            request: { query: ME_QUERY },
            result: { data: { me: authUser } },
          },
          {
            request: { query: FRIENDS_QUERY },
            error: new Error("Friends unavailable"),
          },
          {
            request: { query: PENDING_REQUESTS_QUERY },
            result: { data: { pendingFriendRequests: [] } },
          },
        ]}
        cache={new InMemoryCache()}
      >
        <RouterProvider router={router} />
      </MockedProvider>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Friends unavailable");
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByText("No friends yet")).not.toBeInTheDocument();
  });
});
