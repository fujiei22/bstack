<?php
// 文章區塊 helper：標籤跨行寫，所以帶 class 的行數少（虛構樣本）
class PostRenderer
{
    public static function block(array $p): string
    {
        $start = "<article data-fade class='post-block {$p['style']}'
            data-id='{$p['id']}'>";
        $button = "<span class='post-button-wrap'>
            <a class='post-button' href='{$p['url']}'>{$p['label']}</a>
        </span>";
        return $start . $button . '</article>';
    }
}
