// A single hitch, a pause, or a fast screen at 90/120 Hz should not resize
// every GPU target. Count missed 60 Hz deadlines over sustained play instead.
export class Resolution {
  scale=1
  elapsed=0
  frames=0
  late=0
  clean=0

  sample(dt) {
    if (dt<=0) return false
    this.elapsed+=dt
    this.frames++
    if (dt>.021) this.late++
    if (this.elapsed<1.25) return false
    // At 120 Hz a mix of 8 and 25 ms frames can still exceed 60 fps.
    // Reallocating all render targets would add a hitch without a deficit.
    const belowBudget=this.frames<58*this.elapsed
    const ratio=this.late/this.frames
    this.elapsed=this.frames=this.late=0
    const previous=this.scale
    this.clean=ratio<.025 ? this.clean+1 : 0
    if (belowBudget && ratio>.16) this.scale=Math.max(.62,this.scale-.13)
    else if (this.clean>=6) {
      this.scale=Math.min(1,this.scale+.065)
      this.clean=0
    }
    return previous!==this.scale
  }
}
