import assert from "node:assert/strict";
import { onTestFinished, test } from "vitest";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createSession, SessionContext } from "@test/helpers/grocery-agent";

// Vitest resolves Metro aliases and the same deterministic external adapters
// through its test-only configuration; native SDKs stay outside these tests.
const { useGroceryAgentController, useGroceryMessages, useGroceryState } =
  await import("@/hooks/use-grocery-agent");
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

async function mountController(session = createSession()) {
  let current!: ReturnType<typeof useGroceryAgentController>;
  let renderer!: ReturnType<typeof create>;
  function Probe() {
    current = useGroceryAgentController(session.onRunComplete);
    return null;
  }
  await act(async () => {
    renderer = create(createElement(SessionContext, { value: session }, createElement(Probe)));
  });
  const unmount = async () => {
    await act(async () => renderer.unmount());
  };
  onTestFinished(unmount);
  return {
    session,
    unmount,
    async rerender() {
      await act(async () => {
        renderer.update(createElement(SessionContext, { value: session }, createElement(Probe)));
      });
    },
    get current() {
      return current;
    },
    async start(
      command: (
        controller: ReturnType<typeof useGroceryAgentController>,
      ) => Promise<import("@/hooks/use-grocery-agent").GroceryOperationOutcome>,
    ) {
      let promise!: Promise<import("@/hooks/use-grocery-agent").GroceryOperationOutcome>;
      await act(async () => {
        promise = command(current);
      });
      return { promise };
    },
    async finish(
      command: (
        controller: ReturnType<typeof useGroceryAgentController>,
      ) => Promise<import("@/hooks/use-grocery-agent").GroceryOperationOutcome>,
    ) {
      let outcome!: import("@/hooks/use-grocery-agent").GroceryOperationOutcome;
      await act(async () => {
        outcome = await command(current);
      });
      return outcome;
    },
  };
}

test("rapid sends reserve during auth; stopping prevents a late SDK run", async () => {
  const session = createSession();
  const token = Promise.withResolvers<string | null>();
  session.auth.getToken = () => token.promise;
  const control = await mountController(session);
  const first = await control.start((agent) => agent.send("  Milk  "));
  assert.equal(control.current.isRunning, true);
  assert.deepEqual(await control.current.send("Eggs"), { status: "stopped", reason: "busy" });
  const stop = await control.start((agent) => agent.stop());
  await act(async () => {
    token.resolve("test-token");
    assert.deepEqual(await first.promise, { status: "stopped", reason: "cancelled" });
    await stop.promise;
  });
  assert.equal(control.session.calls.run, 0);
  assert.equal(control.current.isRunning, false);
  assert.equal(control.current.failure, null);
  assert.equal(control.session.calls.completed, 0);
});

test("emitted run failure rolls back and exposes the same input for retry", async () => {
  const control = await mountController();
  const { session } = control;
  const before = session.snapshot();
  const error = new Error("Network unavailable");
  session.handlers.run = async (agent) => {
    agent.setState({ notes: "Partial result" });
    agent.pendingInterrupts = [];
    session.emit(error, { threadId: agent.threadId });
  };
  const outcome = await control.finish((agent) => agent.send("  Milk  "));
  assert(outcome.status === "failed");
  assert.equal(outcome.error, error);
  assert.deepEqual(session.snapshot(), before);
  assert.equal(control.current.failedInput, "Milk");
  assert.equal(control.current.error, error.message);
  assert.equal(session.subscriptions, 0);
  session.handlers.run = async () => {};
  assert.deepEqual(await control.finish((agent) => agent.retry()), { status: "success" });
  assert.equal(session.agent.messages.at(-1)?.content, "Milk");
  assert.equal(session.calls.run, 2);
  assert.equal(session.calls.completed, 1);
  assert.equal(control.current.failure, null);
  assert.equal(session.subscriptions, 0);
});

test("a send after the store token expired renews it before the run starts", async () => {
  const session = createSession();
  session.copilotkit.headers = { "X-Kroger-Access-Token": "expired" };
  session.auth.getShoppingToken = async () => "renewed";
  const control = await mountController(session);
  let sent: Record<string, string> = {};
  session.handlers.run = async () => {
    sent = session.copilotkit.headers;
  };
  assert.deepEqual(await control.finish((agent) => agent.send("Add to cart")), {
    status: "success",
  });
  assert.deepEqual(sent, {
    Authorization: "Bearer test-token",
    "X-Kroger-Access-Token": "renewed",
  });
});

test.each([
  ["is not connected", async () => null],
  ["cannot be reached", () => Promise.reject(new Error("Offline"))],
])("chat still works when the store %s, without an old store token", async (_, getToken) => {
  const session = createSession();
  session.copilotkit.headers = { "X-Kroger-Access-Token": "expired" };
  session.auth.getShoppingToken = getToken;
  const control = await mountController(session);
  assert.deepEqual(await control.finish((agent) => agent.send("Milk")), { status: "success" });
  assert.equal(session.calls.run, 1);
  assert.equal(session.copilotkit.headers["X-Kroger-Access-Token"] ?? null, null);
});

test("unrelated agent errors and nonfatal errors do not fail the active send", async () => {
  const control = await mountController();
  control.session.handlers.run = async () => {
    control.session.emit(new Error("Other agent"), { agentId: "another-agent" });
    control.session.emit(new Error("Nonfatal"), { code: "diagnostic" });
  };
  assert.deepEqual(await control.finish((agent) => agent.send("Milk")), { status: "success" });
  assert.equal(control.session.subscriptions, 0);
});

test("rejected runs restore conversation state and clean up subscriptions", async () => {
  const control = await mountController();
  const before = control.session.snapshot();
  control.session.handlers.run = async () => {
    throw new Error("Disconnected");
  };
  assert.equal((await control.finish((agent) => agent.send("Milk"))).status, "failed");
  assert.deepEqual(control.session.snapshot(), before);
  assert.equal(control.current.failedInput, "Milk");
  assert.equal(control.session.subscriptions, 0);
  assert.equal(control.current.isRunning, false);
});

test("opening a thread joins the stopped run and restores it if connection fails", async () => {
  const control = await mountController();
  const { session } = control;
  const run = Promise.withResolvers<void>();
  session.handlers.run = () => run.promise;
  const sending = await control.start((agent) => agent.send("Milk"));
  const before = session.snapshot();
  session.handlers.connect = async () => {
    session.emit(new Error("Cannot open chat"), { code: "agent_connect_failed" });
  };
  const opening = await control.start((agent) => agent.openThread("another-thread"));
  assert.equal(session.calls.stop, 1);
  assert.equal(session.calls.connect, 0);
  assert.deepEqual(await control.current.openThread("third-thread"), {
    status: "stopped",
    reason: "busy",
  });
  await act(async () => {
    run.resolve();
    assert.deepEqual(await sending.promise, { status: "stopped", reason: "cancelled" });
    assert.equal((await opening.promise).status, "failed");
  });
  assert.equal(session.calls.connect, 1);
  assert.deepEqual(session.snapshot(), before);
  assert.equal(control.current.failure?.operation, "open-thread");
  assert.equal(control.current.failedInput, null);
  assert.equal(session.subscriptions, 0);
});

test("stopping a thread open during auth restores the chat without an error", async () => {
  const session = createSession();
  const token = Promise.withResolvers<string | null>();
  session.auth.getToken = () => token.promise;
  const control = await mountController(session);
  const before = session.snapshot();
  const opening = await control.start((agent) => agent.openThread("another-thread"));
  const stop = await control.start((agent) => agent.stop());
  await act(async () => {
    token.resolve("test-token");
    assert.deepEqual(await opening.promise, { status: "stopped", reason: "cancelled" });
    assert.deepEqual(await stop.promise, { status: "stopped", reason: "cancelled" });
  });
  assert.deepEqual(control.session.snapshot(), before);
  assert.equal(control.session.calls.connect, 0);
  assert.equal(control.current.failure, null);
  assert.equal(control.current.isRunning, false);
});

test("stopping a rejected SDK connection is cancellation, not a failed thread open", async () => {
  const control = await mountController();
  const before = control.session.snapshot();
  const connection = Promise.withResolvers<void>();
  control.session.handlers.connect = () => connection.promise;
  const opening = await control.start((agent) => agent.openThread("another-thread"));
  const stop = await control.start((agent) => agent.stop());
  assert.equal(control.session.calls.stop, 1);
  await act(async () => {
    connection.reject(new Error("Aborted"));
    assert.deepEqual(await opening.promise, { status: "stopped", reason: "cancelled" });
    await stop.promise;
  });
  assert.deepEqual(control.session.snapshot(), before);
  assert.equal(control.current.failure, null);
  assert.equal(control.session.subscriptions, 0);
});

test("new chat waits for the old run; its late rejection cannot restore the old chat", async () => {
  const control = await mountController();
  const run = Promise.withResolvers<void>();
  control.session.handlers.run = () => run.promise;
  const sending = await control.start((agent) => agent.send("Milk"));
  const starting = await control.start((agent) => agent.startNewChat());
  assert.equal(control.session.agent.threadId, "original-thread");
  await act(async () => {
    run.reject(new Error("Old run ended"));
    assert.equal((await sending.promise).status, "stopped");
    assert.deepEqual(await starting.promise, { status: "success" });
  });
  assert.notEqual(control.current.activeThreadId, "original-thread");
  assert.deepEqual(control.session.agent.messages, []);
  assert.deepEqual(control.session.agent.pendingInterrupts, []);
  assert.equal(control.current.failure, null);
  assert.equal(control.session.subscriptions, 0);
});

test("late errors from an old thread do not roll back a newer thread connection", async () => {
  const control = await mountController();
  const { session } = control;
  session.handlers.connect = async (agent) => {
    agent.setMessages([{ id: "new", role: "assistant", content: "New conversation" }]);
    session.emit(new Error("Old replay failed"), {
      code: "agent_connect_failed",
      threadId: "original-thread",
    });
  };
  assert.deepEqual(await control.finish((agent) => agent.openThread("another-thread")), {
    status: "success",
  });
  assert.equal(control.current.activeThreadId, "another-thread");
  assert.equal(session.agent.messages[0].content, "New conversation");
  assert.equal(control.current.failure, null);
  assert.equal(session.subscriptions, 0);
});

test("unmount while refreshing auth prevents a late send", async () => {
  const session = createSession();
  const token = Promise.withResolvers<string | null>();
  session.auth.getToken = () => token.promise;
  const control = await mountController(session);
  const sending = await control.start((agent) => agent.send("Milk"));
  await control.unmount();
  token.resolve("test-token");
  assert.deepEqual(await sending.promise, { status: "stopped", reason: "cancelled" });
  assert.equal(control.session.calls.run, 0);
  assert.equal(control.session.calls.completed, 0);
  assert.deepEqual(control.session.copilotkit.headers, {});
});

test("unmount stops the in-flight run and ignores its late completion", async () => {
  const control = await mountController();
  const run = Promise.withResolvers<void>();
  control.session.handlers.run = () => run.promise;
  const sending = await control.start((agent) => agent.send("Milk"));
  await control.unmount();
  assert.equal(control.session.calls.stop, 1);
  run.resolve();
  assert.deepEqual(await sending.promise, { status: "stopped", reason: "cancelled" });
  assert.equal(control.session.calls.completed, 0);
  assert.equal(control.session.subscriptions, 0);
});

test("a disposed thread open cannot restore its snapshot over a remounted controller", async () => {
  const session = createSession();
  const oldController = await mountController(session);
  const connection = Promise.withResolvers<void>();
  session.handlers.connect = () => connection.promise;
  const opening = await oldController.start((agent) => agent.openThread("abandoned-thread"));
  await oldController.unmount();

  const nextController = await mountController(session);
  session.handlers.connect = async (agent) => {
    agent.setMessages([{ id: "new", role: "assistant", content: "New conversation" }]);
  };
  assert.deepEqual(await nextController.finish((agent) => agent.openThread("new-thread")), {
    status: "success",
  });
  const newConversation = session.snapshot();
  connection.reject(new Error("Old connection ended"));
  assert.deepEqual(await opening.promise, { status: "stopped", reason: "cancelled" });
  assert.deepEqual(session.snapshot(), newConversation);
  assert.equal(nextController.current.failure, null);
  assert.equal(session.subscriptions, 0);
});

test("blank commands, retry without a failure, and idle stop leave the chat alone", async () => {
  const control = await mountController();
  const before = control.session.snapshot();
  for (const command of [
    (agent: ReturnType<typeof useGroceryAgentController>) => agent.send("  "),
    (agent: ReturnType<typeof useGroceryAgentController>) => agent.openThread("  "),
    (agent: ReturnType<typeof useGroceryAgentController>) => agent.retry(),
    (agent: ReturnType<typeof useGroceryAgentController>) => agent.stop(),
  ]) {
    assert.deepEqual(await control.finish(command), { status: "stopped", reason: "noop" });
  }
  assert.deepEqual(await control.finish((agent) => agent.openThread("original-thread")), {
    status: "success",
  });
  assert.deepEqual(control.session.snapshot(), before);
  assert.equal(control.session.calls.connect, 0);
  assert.equal(control.session.calls.run, 0);
});

test("replacing the SDK agent cancels old work without stopping the replacement", async () => {
  const control = await mountController();
  const { session } = control;
  const oldAgent = session.agent;
  const stoppedAgents: import("./helpers/grocery-agent").FixtureAgent[] = [];
  const run = Promise.withResolvers<void>();
  session.handlers.run = () => run.promise;
  session.handlers.stop = (agent) => stoppedAgents.push(agent);
  const sending = await control.start((agent) => agent.send("Milk"));
  session.agent = createSession().agent;
  await control.rerender();
  const stopping = await control.start((agent) => agent.stop());
  const starting = await control.start((agent) => agent.startNewChat());
  assert.deepEqual(stoppedAgents, [oldAgent]);
  await act(async () => {
    run.resolve();
    assert.equal((await sending.promise).status, "stopped");
    assert.equal((await stopping.promise).status, "stopped");
    assert.deepEqual(await starting.promise, { status: "success" });
  });
  assert.equal(control.current.isRunning, false);
  assert.equal(control.current.failure, null);
  assert.equal(session.calls.completed, 0);
});

test("stream notifications update in-place data and preserve unchanged display rows", async () => {
  const session = createSession();
  type StreamSubscriber = {
    onStateChanged?: () => void;
    onMessagesChanged?: () => void;
    onRunFinalized?: () => void;
  };
  const handlers = new Set<StreamSubscriber>();
  Object.assign(session.copilotkit, {
    subscribeToAgentWithOptions(_agent: unknown, subscriber: StreamSubscriber) {
      handlers.add(subscriber);
      return { unsubscribe: () => handlers.delete(subscriber) };
    },
  });
  let state!: ReturnType<typeof useGroceryState>;
  let chat!: ReturnType<typeof useGroceryMessages>;
  function Probe() {
    state = useGroceryState();
    chat = useGroceryMessages();
    return null;
  }
  let renderer!: ReturnType<typeof create>;
  await act(async () => {
    renderer = create(createElement(SessionContext, { value: session }, createElement(Probe)));
  });
  const first = chat.messages[0];
  await act(async () => {
    session.agent.state.notes = "Use oat milk";
    session.agent.messages.push({ id: "new", role: "assistant", content: "Working" });
    session.agent.isRunning = true;
    for (const subscriber of handlers) {
      subscriber.onStateChanged?.();
      subscriber.onMessagesChanged?.();
    }
  });
  assert.equal(state.notes, "Use oat milk");
  assert.equal(chat.messages[0], first);
  assert.equal(chat.isStreaming, true);
  assert.deepEqual(chat.messages[1], { id: "new", role: "assistant", content: "Working" });
  const rows = chat.messages;
  await act(async () => {
    session.agent.isRunning = false;
    for (const subscriber of handlers) subscriber.onRunFinalized?.();
  });
  assert.equal(chat.messages, rows);
  assert.equal(chat.isStreaming, false);
  await act(async () => renderer.unmount());
  assert.equal(handlers.size, 0);
});
