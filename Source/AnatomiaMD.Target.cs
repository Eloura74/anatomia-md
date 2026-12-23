using UnrealBuildTool;
public class AnatomiaMDTarget : TargetRules {
  public AnatomiaMDTarget(TargetInfo Target) : base(Target) {
    Type = TargetType.Game;
    DefaultBuildSettings = BuildSettingsVersion.Latest;
    IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
    ExtraModuleNames.Add("AnatomiaMD");
  }
}
