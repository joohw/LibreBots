// Shared by the streaming gateway and every Agent workspace operation.
// Synchronous acquisition prevents an operation/control race within this API.
export class WorkspaceAccess {
  private controller?: string;
  private operations = 0;

  acquire(id: string) {
    if (this.controller || this.operations) throw new Error('desktop.busy');
    this.controller = id;
  }

  release(id: string) {
    if (this.controller === id) this.controller = undefined;
  }

  get controlled() { return this.controller !== undefined; }
  get busy() { return this.controlled || this.operations > 0; }

  async run<T>(operation: () => Promise<T>): Promise<T> {
    if (this.controller) throw new Error('The user is controlling the desktop. Wait until control is returned, then take a fresh screenshot before continuing.');
    this.operations++;
    try { return await operation(); }
    finally { this.operations--; }
  }
}

export const workspaceAccess = new WorkspaceAccess();
