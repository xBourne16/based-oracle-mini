type MiniAppHost = {
  isInMiniApp: () => Promise<boolean>;
  actions: { ready: () => Promise<void> };
};

// Only a verified SDK host is treated as a Mini App, never a URL query flag.
export async function initializeMiniApp(host: MiniAppHost): Promise<boolean> {
  try {
    if (!(await host.isInMiniApp())) return false;
  } catch {
    return false;
  }
  // A host that fails to acknowledge ready is still a host. Do not fall back
  // to the wrong wallet because of a transport error.
  void Promise.resolve().then(() => host.actions.ready()).catch(() => {});
  return true;
}
