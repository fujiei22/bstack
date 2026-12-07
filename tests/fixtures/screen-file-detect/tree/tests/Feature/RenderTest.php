<?php
class RenderTest
{
    public function testBlock()
    {
        $this->assertSame("<article class='post-block'>", PostRenderer::start());
        $this->assertSame("<span class='post-button-wrap'>", PostRenderer::wrap());
        $this->assertSame("<a class='post-button' href='/x'>", PostRenderer::link());
        $this->assertSame("<i class='badge-icon'></i>", TwoLineBadge::icon());
    }
}
