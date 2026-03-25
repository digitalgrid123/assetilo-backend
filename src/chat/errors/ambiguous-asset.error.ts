export class AmbiguousAssetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AmbiguousAssetError';
    Object.setPrototypeOf(this, AmbiguousAssetError.prototype);
  }
}
