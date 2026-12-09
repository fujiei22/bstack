<?php
class AdminFormController
{
    public function render(): string
    {
        $html = '<form class="admin-form">';
        $html .= '<label class="field-label">名稱</label>';
        $html .= '<input class="field-input" name="name">';
        $html .= '<span class="field-error" style="color:#d93025">必填</span>';
        $html .= '<button class="btn-primary" type="submit">送出</button>';
        $html .= '</form>';
        return $html;
    }
}
