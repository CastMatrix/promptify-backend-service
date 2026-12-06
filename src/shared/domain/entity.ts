export abstract class Entity<TId extends string> {
  protected constructor(
    public readonly id: TId,
    public readonly createdAt: Date,
    private updatedAtValue: Date,
  ) {}

  get updatedAt(): Date {
    return this.updatedAtValue;
  }

  protected touch(at: Date): void {
    this.updatedAtValue = at;
  }
}
