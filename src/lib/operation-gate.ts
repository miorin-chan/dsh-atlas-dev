/** A single in-process write gate shared by profile-mutating Atlas Dev services. */
export class OperationGate {
  private active = false

  get busy(): boolean {
    return this.active
  }

  tryEnter(): boolean {
    if (this.active) return false
    this.active = true
    return true
  }

  leave(): void {
    this.active = false
  }
}
