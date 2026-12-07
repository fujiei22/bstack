<?php
// 小徽章 helper：只有兩行帶 class 的標籤，低於門檻（虛構樣本）
class TwoLineBadge
{
    public static function render(string $t): string
    {
        $html = "<span class='badge'>";
        $html .= "<i class='badge-icon'></i>{$t}</span>";
        return $html;
    }
}
