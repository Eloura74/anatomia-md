using UnrealBuildTool;
public class AnatomiaMDEditorTarget : TargetRules {
  public AnatomiaMDEditorTarget(TargetInfo Target) : base(Target) {
    Type = TargetType.Editor;
    DefaultBuildSettings = BuildSettingsVersion.Latest;
    IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
    ExtraModuleNames.Add("AnatomiaMD");
  }
}
