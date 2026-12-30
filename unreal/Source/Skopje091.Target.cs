using UnrealBuildTool;

public class Skopje091Target : TargetRules
{
	public Skopje091Target(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Game;
		DefaultBuildSettings = BuildSettingsVersion.V8;
		IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_9;
		ExtraModuleNames.Add("Skopje091");
	}
}
