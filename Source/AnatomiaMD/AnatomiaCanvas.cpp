#include "AnatomiaCanvas.h"
#include "AnatomiaController.h"
#include "Input/Events.h"
#include "Input/Reply.h"
#include "InputCoreTypes.h"

void SAnatomiaCanvas::Construct(const FArguments& Args, AAnatomiaController* InViewer)
{
	Viewer = InViewer;
}

FVector2D SAnatomiaCanvas::PixelOf(const FGeometry& Geometry, const FPointerEvent& Event)
{
	// La surface couvre toute la vue : position dans le widget = pixel de la vue.
	const auto Screen = Event.GetScreenSpacePosition();
	const auto Origin = Geometry.GetAbsolutePosition();
	return FVector2D(static_cast<double>(Screen.X) - static_cast<double>(Origin.X),
		static_cast<double>(Screen.Y) - static_cast<double>(Origin.Y));
}

FReply SAnatomiaCanvas::OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event)
{
	Last = PixelOf(Geometry, Event);
	Travel = 0.f;
	bPressed = true;
	bDoubleClick = false;
	return FReply::Handled().CaptureMouse(SharedThis(this)).SetUserFocus(SharedThis(this), EFocusCause::Mouse);
}

FReply SAnatomiaCanvas::OnMouseButtonDoubleClick(const FGeometry& Geometry, const FPointerEvent& Event)
{
	const FReply Reply = OnMouseButtonDown(Geometry, Event);
	bDoubleClick = true;
	return Reply;
}

FReply SAnatomiaCanvas::OnMouseButtonUp(const FGeometry& Geometry, const FPointerEvent& Event)
{
	if (bPressed && Viewer.IsValid() && Event.GetEffectingButton() == EKeys::LeftMouseButton && Travel < 5.f)
	{
		Viewer->ClickAt(PixelOf(Geometry, Event), Event.IsControlDown(), bDoubleClick);
	}
	bPressed = false;
	if (Viewer.IsValid()) Viewer->SetDragging(false);
	return FReply::Handled().ReleaseMouseCapture();
}

FReply SAnatomiaCanvas::OnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event)
{
	if (!Viewer.IsValid()) return FReply::Unhandled();
	const FVector2D Pixel = PixelOf(Geometry, Event);
	Viewer->HoverAt(Pixel);
	if (bPressed)
	{
		const FVector2D Delta = Pixel - Last;
		Travel += static_cast<float>(Delta.Size());
		if (Travel >= 5.f)
		{
			Viewer->SetDragging(true);
			if (Event.IsMouseButtonDown(EKeys::RightMouseButton) || Event.IsMouseButtonDown(EKeys::MiddleMouseButton)
				|| Event.IsShiftDown())
			{
				Viewer->Pan(Delta);
			}
			else
			{
				Viewer->Orbit(Delta);
			}
		}
	}
	Last = Pixel;
	return FReply::Handled();
}

FReply SAnatomiaCanvas::OnMouseWheel(const FGeometry& Geometry, const FPointerEvent& Event)
{
	if (Viewer.IsValid()) Viewer->Zoom(Event.GetWheelDelta());
	return FReply::Handled();
}

void SAnatomiaCanvas::OnMouseLeave(const FPointerEvent& Event)
{
	if (Viewer.IsValid()) Viewer->HoverEnd();
}

void SAnatomiaCanvas::OnMouseCaptureLost(const FCaptureLostEvent& Event)
{
	bPressed = false;
	if (Viewer.IsValid()) Viewer->SetDragging(false);
}

FReply SAnatomiaCanvas::OnKeyDown(const FGeometry& Geometry, const FKeyEvent& Event)
{
	return Viewer.IsValid() && Viewer->Shortcut(Event.GetKey(), Event.IsControlDown())
		? FReply::Handled() : FReply::Unhandled();
}
